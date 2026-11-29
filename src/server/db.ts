import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import type {
  ApiItem,
  ApiNote,
  ApiUnsafeSite,
  Bootstrap,
  CategoryNode,
  LinkRef,
  SyncStatus,
  TagRef,
} from '../shared/types.js'
import { domainOf, hostMatchesToken, normaliseToken } from '../shared/url.js'
import { FILE_BY_NAME, UNSAFE_LABEL } from './files.js'
import { TAG_DEFS } from './tags.js'
import { DATASET_FORMAT, type Dataset, type FileCacheEntry } from './model.js'

const SCHEMA_VERSION = 2
const PATH_SEP = '\u001f'

export type Db = Database.Database

export function openDatabase(dbPath: string): Db {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true })
  const db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')
  db.pragma('foreign_keys = ON')
  db.pragma('temp_store = MEMORY')
  migrate(db)
  const version = db.pragma('user_version', { simple: true })
  if (version !== SCHEMA_VERSION) {
    throw new Error(`Unexpected database schema version ${String(version)}`)
  }
  // A process that died mid-sync left a stale "syncing" flag behind.
  const stale = db
    .prepare("SELECT status, last_success_at FROM sync_state WHERE id = 1")
    .get() as { status: string; last_success_at: string | null } | undefined
  if (stale?.status === 'syncing') {
    db.prepare(
      "UPDATE sync_state SET status = 'error', message = ?, degraded = 1 WHERE id = 1",
    ).run('The previous sync was interrupted. Showing the last good snapshot.')
  }
  return db
}

function migrate(db: Db): void {
  const version = db.pragma('user_version', { simple: true }) as number
  if (version !== 0 && version !== SCHEMA_VERSION) {
    for (const table of [
      'memberships',
      'notes',
      'unsafe_sites',
      'items',
      'file_sources',
      'sync_state',
    ]) {
      db.exec(`DROP TABLE IF EXISTS ${table}`)
    }
    db.pragma('user_version = 0')
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS sync_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      last_success_at TEXT,
      last_attempt_at TEXT,
      status TEXT NOT NULL DEFAULT 'idle',
      message TEXT,
      commit_sha TEXT,
      dataset_version TEXT,
      duration_ms INTEGER,
      degraded INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS file_sources (
      name TEXT PRIMARY KEY,
      content TEXT NOT NULL,
      etag TEXT,
      last_modified TEXT,
      sha TEXT,
      fetched_at TEXT NOT NULL,
      is_unsafe INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY,
      url_key TEXT NOT NULL UNIQUE,
      url TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      file TEXT NOT NULL,
      file_label TEXT NOT NULL,
      flags TEXT NOT NULL DEFAULT '[]',
      aliases TEXT NOT NULL DEFAULT '[]',
      links TEXT NOT NULL DEFAULT '[]',
      tags TEXT NOT NULL DEFAULT '[]',
      order_index INTEGER NOT NULL,
      first_seen TEXT NOT NULL,
      last_seen TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memberships (
      item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      file TEXT NOT NULL,
      file_label TEXT NOT NULL,
      path TEXT NOT NULL,
      path_key TEXT NOT NULL,
      order_index INTEGER NOT NULL,
      PRIMARY KEY (item_id, path_key)
    );

    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY,
      file TEXT NOT NULL,
      file_label TEXT NOT NULL,
      path TEXT NOT NULL,
      path_key TEXT NOT NULL,
      text TEXT NOT NULL,
      order_index INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS unsafe_sites (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      aliases TEXT NOT NULL DEFAULT '[]',
      url TEXT,
      description TEXT NOT NULL DEFAULT '',
      section_path TEXT NOT NULL DEFAULT '[]',
      section_key TEXT NOT NULL,
      danger INTEGER NOT NULL DEFAULT 1,
      informational INTEGER NOT NULL DEFAULT 0,
      order_index INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_items_order ON items(order_index);
    CREATE INDEX IF NOT EXISTS idx_items_file ON items(file);
    CREATE INDEX IF NOT EXISTS idx_memberships_path ON memberships(path_key);
    CREATE INDEX IF NOT EXISTS idx_notes_path ON notes(path_key);
    CREATE INDEX IF NOT EXISTS idx_unsafe_key ON unsafe_sites(section_key);

    INSERT OR IGNORE INTO sync_state (id, status) VALUES (1, 'idle');
  `)
  db.pragma(`user_version = ${SCHEMA_VERSION}`)
}

export function hasData(db: Db): boolean {
  const row = db
    .prepare(
      'SELECT (SELECT COUNT(*) FROM items) AS items, (SELECT COUNT(*) FROM file_sources) AS files',
    )
    .get() as { items: number; files: number }
  return row.items > 0 && row.files > 0
}

export function getFileSources(db: Db): Map<string, FileCacheEntry> {
  const rows = db
    .prepare(
      'SELECT name, content, etag, last_modified, sha, fetched_at, is_unsafe FROM file_sources',
    )
    .all() as Array<{
    name: string
    content: string
    etag: string | null
    last_modified: string | null
    sha: string | null
    fetched_at: string
    is_unsafe: number
  }>
  return new Map(
    rows.map((row) => [
      row.name,
      {
        name: row.name,
        content: row.content,
        etag: row.etag,
        lastModified: row.last_modified,
        sha: row.sha,
        fetchedAt: row.fetched_at,
        isUnsafe: row.is_unsafe === 1,
      },
    ]),
  )
}

export function oldUrlKeys(db: Db): Set<string> {
  const rows = db.prepare('SELECT url_key FROM items').all() as Array<{ url_key: string }>
  return new Set(rows.map((row) => row.url_key))
}

export function setSyncStart(db: Db): void {
  const now = new Date().toISOString()
  db.prepare(
    "UPDATE sync_state SET status = 'syncing', last_attempt_at = ?, message = NULL WHERE id = 1",
  ).run(now)
}

export function setSyncFailure(db: Db, message: string, durationMs: number): void {
  db.prepare(
    `UPDATE sync_state
     SET status = 'error', message = ?, duration_ms = ?, degraded = 1,
         last_attempt_at = ?
     WHERE id = 1`,
  ).run(message, durationMs, new Date().toISOString())
}

export function replaceDataset(db: Db, dataset: Dataset, durationMs: number): void {
  const now = new Date().toISOString()
  const firstSeen = new Map<string, string>()
  const previous = db.prepare('SELECT url_key, first_seen FROM items').all() as Array<{
    url_key: string
    first_seen: string
  }>
  for (const row of previous) firstSeen.set(row.url_key, row.first_seen)

  const insertItem = db.prepare(`
    INSERT INTO items
      (url_key, url, title, description, file, file_label, flags, aliases, links, tags,
       order_index, first_seen, last_seen)
    VALUES
      (@urlKey, @url, @title, @description, @file, @fileLabel, @flags, @aliases, @links, @tags,
       @orderIndex, @firstSeen, @lastSeen)
  `)
  const insertMembership = db.prepare(`
    INSERT OR IGNORE INTO memberships
      (item_id, file, file_label, path, path_key, order_index)
    VALUES
      (@itemId, @file, @fileLabel, @path, @pathKey, @orderIndex)
  `)
  const insertNote = db.prepare(`
    INSERT INTO notes (file, file_label, path, path_key, text, order_index)
    VALUES (@file, @fileLabel, @path, @pathKey, @text, @orderIndex)
  `)
  const insertUnsafe = db.prepare(`
    INSERT INTO unsafe_sites
      (name, aliases, url, description, section_path, section_key, danger, informational, order_index)
    VALUES
      (@name, @aliases, @url, @description, @sectionPath, @sectionKey, @danger, @informational, @orderIndex)
  `)
  const insertFile = db.prepare(`
    INSERT INTO file_sources (name, content, etag, last_modified, sha, fetched_at, is_unsafe)
    VALUES (@name, @content, @etag, @lastModified, @sha, @fetchedAt, @isUnsafe)
  `)

  const replace = db.transaction((data: Dataset) => {
    db.prepare('DELETE FROM memberships').run()
    db.prepare('DELETE FROM notes').run()
    db.prepare('DELETE FROM unsafe_sites').run()
    db.prepare('DELETE FROM items').run()
    db.prepare('DELETE FROM file_sources').run()

    for (const item of data.items) {
      const result = insertItem.run({
        urlKey: item.urlKey,
        url: item.url,
        title: item.title,
        description: item.description,
        file: item.file,
        fileLabel: item.fileLabel,
        flags: JSON.stringify(item.flags),
        aliases: JSON.stringify(item.aliases),
        links: JSON.stringify(item.links),
        tags: JSON.stringify(item.tags),
        orderIndex: item.orderIndex,
        firstSeen: firstSeen.get(item.urlKey) ?? now,
        lastSeen: now,
      })
      const itemId = Number(result.lastInsertRowid)
      for (const membership of item.memberships) {
        insertMembership.run({
          itemId,
          file: membership.file,
          fileLabel: membership.fileLabel,
          path: JSON.stringify(membership.sectionPath),
          pathKey: membership.sectionPath.join(PATH_SEP),
          orderIndex: membership.orderIndex,
        })
      }
    }

    for (const note of data.notes) {
      insertNote.run({
        file: note.file,
        fileLabel: note.fileLabel,
        path: JSON.stringify(note.sectionPath),
        pathKey: note.sectionPath.join(PATH_SEP),
        text: note.text,
        orderIndex: note.orderIndex,
      })
    }

    for (const site of data.unsafe) {
      insertUnsafe.run({
        name: site.name,
        aliases: JSON.stringify(site.aliases),
        url: site.url,
        description: site.description,
        sectionPath: JSON.stringify(site.sectionPath),
        sectionKey: site.sectionPath.join(PATH_SEP),
        danger: site.danger ? 1 : 0,
        informational: site.informational ? 1 : 0,
        orderIndex: 0,
      })
    }

    for (const file of data.files) {
      insertFile.run({
        name: file.name,
        content: file.content,
        etag: file.etag,
        lastModified: file.lastModified,
        sha: file.sha,
        fetchedAt: file.fetchedAt,
        isUnsafe: file.isUnsafe ? 1 : 0,
      })
    }

    db.prepare(
      `UPDATE sync_state
       SET status = 'idle', last_success_at = ?, last_attempt_at = ?, message = ?,
           commit_sha = ?, dataset_version = ?, duration_ms = ?, degraded = ?
       WHERE id = 1`,
    ).run(
      now,
      now,
      data.message,
      data.commitSha,
      `${DATASET_FORMAT}:${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      durationMs,
      data.degraded ? 1 : 0,
    )
  })

  replace(dataset)
  db.pragma('optimize')
  try {
    db.pragma('wal_checkpoint(TRUNCATE)')
  } catch {
    // A busy reader must not turn a successful sync into a failure.
  }
}

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}

export function getStatus(db: Db): SyncStatus {
  const row = db
    .prepare(
      `SELECT last_success_at, last_attempt_at, status, message, commit_sha, dataset_version,
              duration_ms, degraded
       FROM sync_state WHERE id = 1`,
    )
    .get() as
    | {
        last_success_at: string | null
        last_attempt_at: string | null
        status: 'idle' | 'syncing' | 'error'
        message: string | null
        commit_sha: string | null
        dataset_version: string | null
        duration_ms: number | null
        degraded: number
      }
    | undefined

  const counts = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM items) AS items,
              (SELECT COUNT(*) FROM unsafe_sites) AS unsafe,
              (SELECT COUNT(*) FROM file_sources) AS files`,
    )
    .get() as { items: number; unsafe: number; files: number }

  return {
    status: row?.status ?? 'idle',
    lastSyncAt: row?.last_success_at ?? null,
    lastAttemptAt: row?.last_attempt_at ?? null,
    message: row?.message ?? null,
    degraded: (row?.degraded ?? 0) === 1,
    itemCount: counts.items,
    unsafeCount: counts.unsafe,
    fileCount: counts.files,
    commitSha: row?.commit_sha ?? null,
    datasetVersion: row?.dataset_version ?? null,
    durationMs: row?.duration_ms ?? null,
  }
}

export function getLastAttemptMs(db: Db): number {
  const row = db.prepare('SELECT last_attempt_at FROM sync_state WHERE id = 1').get() as
    | { last_attempt_at: string | null }
    | undefined
  if (!row?.last_attempt_at) return 0
  const value = Date.parse(row.last_attempt_at)
  return Number.isFinite(value) ? value : 0
}

interface UnsafeToken {
  token: string
  name: string
}

function unsafeTokens(db: Db): UnsafeToken[] {
  const rows = db
    .prepare('SELECT name, aliases FROM unsafe_sites WHERE danger = 1 AND informational = 0')
    .all() as Array<{ name: string; aliases: string }>
  const tokens: UnsafeToken[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    const aliases = parseJson<string[]>(row.aliases, [row.name])
    for (const alias of aliases) {
      const token = normaliseToken(alias)
      if (token.length < 4 || seen.has(token)) continue
      seen.add(token)
      tokens.push({ token, name: row.name })
    }
  }
  return tokens
}

function unsafeMatch(host: string, tokens: UnsafeToken[]): string | null {
  for (const entry of tokens) {
    if (hostMatchesToken(host, entry.token)) return entry.name
  }
  return null
}

interface CategoryBuild {
  path: string[]
  pathKey: string
  file: string
  group: string
  ids: Set<number>
  direct: number
  notes: number
  order: number
  children: Map<string, CategoryBuild>
}

export function getBootstrap(db: Db): Bootstrap {
  const itemRows = db
    .prepare(
      `SELECT id, url, title, description, file, file_label, flags, aliases, links, tags, order_index
       FROM items ORDER BY order_index ASC`,
    )
    .all() as Array<{
    id: number
    url: string
    title: string
    description: string
    file: string
    file_label: string
    flags: string
    aliases: string
    links: string
    tags: string
    order_index: number
  }>

  const membershipRows = db
    .prepare(
      'SELECT item_id, file, file_label, path, order_index FROM memberships ORDER BY order_index ASC',
    )
    .all() as Array<{
    item_id: number
    file: string
    file_label: string
    path: string
    order_index: number
  }>

  const memberships = new Map<number, Array<{ path: string[]; orderIndex: number }>>()
  for (const row of membershipRows) {
    const list = memberships.get(row.item_id) ?? []
    list.push({ path: parseJson<string[]>(row.path, []), orderIndex: row.order_index })
    memberships.set(row.item_id, list)
  }

  const noteRows = db
    .prepare(
      'SELECT id, file, file_label, path, text FROM notes ORDER BY order_index ASC',
    )
    .all() as Array<{ id: number; file: string; file_label: string; path: string; text: string }>

  const tokens = unsafeTokens(db)
  const items: ApiItem[] = itemRows.map((row) => {
    const sections = (memberships.get(row.id) ?? []).map((entry) => entry.path)
    return {
      id: row.id,
      url: row.url,
      title: row.title,
      desc: row.description,
      file: row.file,
      fileLabel: row.file_label,
      sections: sections.length > 0 ? sections : [[row.file_label]],
      tags: parseJson<TagRef[]>(row.tags, []),
      flags: parseJson<ApiItem['flags']>(row.flags, []),
      aliases: parseJson<LinkRef[]>(row.aliases, []),
      links: parseJson<LinkRef[]>(row.links, []),
      order: row.order_index,
      unsafe: unsafeMatch(domainOf(row.url), tokens),
    }
  })

  const notes: ApiNote[] = noteRows.map((row) => ({
    id: row.id,
    path: parseJson<string[]>(row.path, []),
    text: row.text,
    file: row.file,
  }))

  const roots = new Map<string, CategoryBuild>()
  const ensure = (
    categoryPath: string[],
    file: string,
    fileLabel: string,
    group: string,
    order: number,
  ): CategoryBuild => {
    const key = categoryPath.join(PATH_SEP)
    const existing = roots.get(key)
    if (existing) {
      existing.order = Math.min(existing.order, order)
      return existing
    }
    const node: CategoryBuild = {
      path: categoryPath,
      pathKey: key,
      file,
      group,
      ids: new Set<number>(),
      direct: 0,
      notes: 0,
      order,
      children: new Map<string, CategoryBuild>(),
    }
    roots.set(key, node)
    return node
  }

  // Every item contributes to its own section and every ancestor section.
  for (const row of membershipRows) {
    const categoryPath = parseJson<string[]>(row.path, [])
    if (categoryPath.length === 0) continue
    const fileMeta = FILE_BY_NAME.get(row.file)
    const group = fileMeta?.group ?? 'More'
    for (let length = 1; length <= categoryPath.length; length += 1) {
      const prefix = categoryPath.slice(0, length)
      const node = ensure(prefix, row.file, row.file_label, group, row.order_index)
      node.ids.add(row.item_id)
      if (length === categoryPath.length) node.direct += 1
    }
    if (categoryPath.length > 1) {
      const parent = ensure(
        categoryPath.slice(0, -1),
        row.file,
        row.file_label,
        group,
        row.order_index,
      )
      const childKey = categoryPath.join(PATH_SEP)
      const child = roots.get(childKey)
      if (child) parent.children.set(childKey, child)
    }
  }

  for (const row of noteRows) {
    const categoryPath = parseJson<string[]>(row.path, [])
    for (let length = 1; length <= categoryPath.length; length += 1) {
      const prefix = categoryPath.slice(0, length)
      const fileMeta = FILE_BY_NAME.get(row.file)
      const group = fileMeta?.group ?? 'More'
      const node = ensure(prefix, row.file, row.file_label, group, 0)
      if (length === categoryPath.length) node.notes += 1
    }
    if (categoryPath.length > 1) {
      const parent = ensure(categoryPath.slice(0, -1), row.file, row.file_label, 'More', 0)
      const child = roots.get(categoryPath.join(PATH_SEP))
      if (child) parent.children.set(child.pathKey, child)
    }
  }

  const toNode = (node: CategoryBuild): CategoryNode => {
    const children = Array.from(node.children.values())
      .filter((child) => child.ids.size > 0 || child.notes > 0)
      .sort((a, b) => a.order - b.order)
      .map(toNode)
    return {
      path: node.path,
      label: node.path[node.path.length - 1] ?? node.path[0] ?? '',
      file: node.file,
      group: node.group,
      count: node.ids.size,
      directCount: node.direct,
      notes: node.notes,
      children,
    }
  }

  const top = Array.from(roots.values())
    .filter((node) => node.path.length === 1 && (node.ids.size > 0 || node.notes > 0))
    .sort((a, b) => a.order - b.order)
    .map(toNode)

  return {
    items,
    categories: top,
    notes,
    tags: TAG_DEFS,
    status: getStatus(db),
    unsafeTokenCount: tokens.length,
    generatedAt: new Date().toISOString(),
  }
}

export function getUnsafe(db: Db): ApiUnsafeSite[] {
  const rows = db
    .prepare(
      `SELECT id, name, aliases, url, description, section_path, danger, informational
       FROM unsafe_sites ORDER BY section_key ASC, order_index ASC, name ASC`,
    )
    .all() as Array<{
    id: number
    name: string
    aliases: string
    url: string | null
    description: string
    section_path: string
    danger: number
    informational: number
  }>
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    aliases: parseJson<string[]>(row.aliases, []),
    url: row.url,
    description: row.description,
    section: parseJson<string[]>(row.section_path, []),
    danger: row.danger === 1,
    informational: row.informational === 1,
  }))
}

export function dbSizeBytes(dbPath: string): number {
  let total = 0
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      total += fs.statSync(`${dbPath}${suffix}`).size
    } catch {
      // Optional sidecar files.
    }
  }
  return total
}

export function wipe(db: Db): void {
  db.transaction(() => {
    db.prepare('DELETE FROM memberships').run()
    db.prepare('DELETE FROM notes').run()
    db.prepare('DELETE FROM unsafe_sites').run()
    db.prepare('DELETE FROM items').run()
    db.prepare('DELETE FROM file_sources').run()
    db.prepare(
      "UPDATE sync_state SET status = 'idle', last_success_at = NULL, last_attempt_at = NULL, message = NULL, commit_sha = NULL, duration_ms = NULL, degraded = 1 WHERE id = 1",
    ).run()
  })()
  db.exec('VACUUM')
}

export { PATH_SEP, UNSAFE_LABEL }
