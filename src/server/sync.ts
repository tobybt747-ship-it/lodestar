import { createHash } from 'node:crypto'
import type { ParseWarning, ParsedItem, ParsedNote, SyncResult } from '../shared/types.js'
import { dedupeKey } from '../shared/url.js'
import { config, SOURCE } from './config.js'
import {
  getFileSources,
  getLastAttemptMs,
  getStatus,
  hasData,
  oldUrlKeys,
  replaceDataset,
  setSyncFailure,
  setSyncStart,
  type Db,
} from './db.js'
import {
  FILE_BY_NAME,
  FILE_META,
  isParsedFile,
  labelForFile,
  UNSAFE_LABEL,
} from './files.js'
import { parseDocument } from './parse.js'
import { deriveTags } from './tags.js'
import { DATASET_FORMAT, type Dataset, type Membership, type MergedItem } from './model.js'

const API = 'https://api.github.com'
const RAW = `${SOURCE.rawBase}`
const INDEX_NAME = 'index'
const UNSAFE_NAME = 'unsafe'

interface RemoteFile {
  name: string
  sha: string | null
}

interface CachedSource {
  name: string
  content: string
  etag: string | null
  lastModified: string | null
  sha: string | null
  fetchedAt: string
  isUnsafe: boolean
}

interface FetchOutcome {
  kind: 'fetched' | 'unchanged' | 'missing'
  file: CachedSource | null
  note: string | null
}

interface GithubResult<T> {
  ok: boolean
  data: T | null
  error: string | null
  rateLimited: boolean
}

function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    accept: 'application/vnd.github+json',
    'user-agent': 'lodestar/1.0 (+local index)',
    'x-github-api-version': '2022-11-28',
  }
  if (config.githubToken) headers.authorization = `Bearer ${config.githubToken}`
  return headers
}

async function githubJson<T>(url: string): Promise<GithubResult<T>> {
  try {
    const response = await fetch(url, {
      headers: githubHeaders(),
      signal: AbortSignal.timeout(config.requestTimeoutMs),
    })
    const remaining = response.headers.get('x-ratelimit-remaining')
    const rateLimited =
      (response.status === 403 || response.status === 429) &&
      (remaining === '0' || response.headers.has('x-ratelimit-reset'))
    if (!response.ok) {
      return {
        ok: false,
        data: null,
        error: `GitHub API returned HTTP ${response.status}`,
        rateLimited,
      }
    }
    const type = response.headers.get('content-type') ?? ''
    if (!type.includes('json')) {
      return {
        ok: false,
        data: null,
        error: 'GitHub API returned a non-JSON response',
        rateLimited,
      }
    }
    const data = (await response.json()) as T
    return { ok: true, data, error: null, rateLimited: false }
  } catch (error) {
    return {
      ok: false,
      data: null,
      error: error instanceof Error ? error.message : 'GitHub API request failed',
      rateLimited: false,
    }
  }
}

async function latestCommitSha(): Promise<GithubResult<string>> {
  const url = `${API}/repos/${SOURCE.repo}/commits?path=${SOURCE.docsPath}&sha=${SOURCE.branch}&per_page=1`
  const result = await githubJson<unknown>(url)
  if (!result.ok) {
    return { ok: false, data: null, error: result.error, rateLimited: result.rateLimited }
  }
  if (!Array.isArray(result.data) || result.data.length === 0) {
    return {
      ok: false,
      data: null,
      error: 'GitHub commits API returned no commits',
      rateLimited: false,
    }
  }
  const first = result.data[0]
  if (typeof first !== 'object' || first === null || typeof (first as { sha?: unknown }).sha !== 'string') {
    return {
      ok: false,
      data: null,
      error: 'GitHub commits API returned an unexpected shape',
      rateLimited: false,
    }
  }
  return { ok: true, data: (first as { sha: string }).sha, error: null, rateLimited: false }
}

async function listDocs(ref: string): Promise<GithubResult<RemoteFile[]>> {
  const url = `${API}/repos/${SOURCE.repo}/contents/${SOURCE.docsPath}?ref=${encodeURIComponent(ref)}`
  const result = await githubJson<unknown>(url)
  if (!result.ok) {
    return { ok: false, data: null, error: result.error, rateLimited: result.rateLimited }
  }
  if (!Array.isArray(result.data)) {
    return {
      ok: false,
      data: null,
      error: 'GitHub contents API returned an unexpected shape',
      rateLimited: false,
    }
  }
  const files: RemoteFile[] = []
  for (const entry of result.data) {
    if (typeof entry !== 'object' || entry === null) continue
    const record = entry as Record<string, unknown>
    if (record['type'] !== 'file') continue
    const name = record['name']
    if (typeof name !== 'string' || !name.endsWith('.md')) continue
    files.push({
      name: name.slice(0, -3),
      sha: typeof record['sha'] === 'string' ? record['sha'] : null,
    })
  }
  return { ok: true, data: files, error: null, rateLimited: false }
}

function staticFileNames(): string[] {
  return [...FILE_META.map((file) => file.name), UNSAFE_NAME].filter(isParsedFile)
}

function looksLikeHtml(body: string): boolean {
  const head = body.slice(0, 400).trimStart().toLowerCase()
  return head.startsWith('<!doctype html') || head.startsWith('<html') || head.includes('<body')
}

async function fetchRaw(
  entry: RemoteFile,
  cached: CachedSource | undefined,
): Promise<FetchOutcome> {
  const url = `${RAW}/${encodeURIComponent(entry.name)}.md`
  const headers: Record<string, string> = {
    accept: 'text/plain, text/markdown;q=0.9',
    'user-agent': 'lodestar/1.0 (+local index)',
  }
  if (cached?.etag) headers['if-none-match'] = cached.etag
  if (cached?.lastModified) headers['if-modified-since'] = cached.lastModified

  let response: Response
  try {
    response = await fetch(url, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(config.requestTimeoutMs),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'network error'
    throw new Error(`Fetch failed for ${entry.name}.md (${message})`, { cause: error })
  }

  if (response.status === 304) {
    if (!cached) {
      throw new Error(`GitHub returned 304 for ${entry.name}.md but no cached copy exists`)
    }
    return { kind: 'unchanged', file: { ...cached }, note: null }
  }

  if (response.status === 404) {
    return {
      kind: cached ? 'unchanged' : 'missing',
      file: cached ? { ...cached } : null,
      note: `${entry.name}.md returned 404`,
    }
  }

  if (!response.ok) {
    throw new Error(`Fetch failed for ${entry.name}.md (HTTP ${response.status})`)
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('text/html')) {
    throw new Error(`GitHub returned HTML instead of markdown for ${entry.name}.md`)
  }

  const body = await response.text()
  if (!body.trim()) {
    throw new Error(`GitHub returned an empty body for ${entry.name}.md`)
  }
  if (looksLikeHtml(body)) {
    throw new Error(`GitHub returned an HTML page for ${entry.name}.md`)
  }

  return {
    kind: 'fetched',
    file: {
      name: entry.name,
      content: body,
      etag: response.headers.get('etag'),
      lastModified: response.headers.get('last-modified'),
      sha: entry.sha ?? createHash('sha256').update(body).digest('hex'),
      fetchedAt: new Date().toISOString(),
      isUnsafe: entry.name === UNSAFE_NAME,
    },
    note: null,
  }
}

async function mapLimit<T, R>(
  values: T[],
  limit: number,
  worker: (value: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(values.length)
  let cursor = 0
  const runners = Array.from({ length: Math.min(limit, values.length) }, async () => {
    while (cursor < values.length) {
      const index = cursor
      cursor += 1
      const value = values[index]
      if (value === undefined) continue
      results[index] = await worker(value, index)
    }
  })
  await Promise.all(runners)
  return results
}

function titleScore(item: ParsedItem): number {
  const words = item.title.split(/\s+/).filter(Boolean).length
  const alpha = /[a-z]/i.test(item.title) ? 8 : 0
  const starred = item.flags.includes('starred') ? 4 : 0
  const featured = item.flags.includes('featured') ? 8 : 0
  return item.title.length + words * 7 + alpha + starred + featured
}

export interface ParsedWithMembership {
  item: ParsedItem
  membership: Membership
}

export function mergeItems(entries: ParsedWithMembership[]): MergedItem[] {
  const byKey = new Map<string, MergedItem>()
  const bestScore = new Map<string, number>()

  for (const { item, membership } of entries) {
    const existing = byKey.get(item.urlKey)
    if (!existing) {
      byKey.set(item.urlKey, {
        url: item.url,
        urlKey: item.urlKey,
        title: item.title,
        description: item.description,
        file: membership.file,
        fileLabel: membership.fileLabel,
        flags: [...item.flags],
        aliases: [...item.aliases],
        links: [...item.links],
        orderIndex: membership.orderIndex,
        memberships: [membership],
        tags: [],
      })
      bestScore.set(item.urlKey, titleScore(item))
      continue
    }

    if (!existing.memberships.some((m) => m.sectionPath.join('\u001f') === membership.sectionPath.join('\u001f'))) {
      existing.memberships.push(membership)
    }
    existing.memberships.sort((a, b) => a.orderIndex - b.orderIndex)
    if (membership.orderIndex < existing.orderIndex) {
      existing.orderIndex = membership.orderIndex
      existing.file = membership.file
      existing.fileLabel = membership.fileLabel
    }

    const score = titleScore(item)
    if (score > (bestScore.get(item.urlKey) ?? 0)) {
      existing.title = item.title
      bestScore.set(item.urlKey, score)
    }
    if (item.description.length > existing.description.length) {
      existing.description = item.description
    }
    for (const flag of item.flags) {
      if (!existing.flags.includes(flag)) existing.flags.push(flag)
    }
    for (const alias of item.aliases) {
      if (!existing.aliases.some((link) => dedupeKey(link.url) === dedupeKey(alias.url))) {
        existing.aliases.push(alias)
      }
    }
    for (const link of item.links) {
      if (!existing.links.some((other) => dedupeKey(other.url) === dedupeKey(link.url))) {
        existing.links.push(link)
      }
    }
  }

  const merged = Array.from(byKey.values())
  for (const item of merged) item.tags = deriveTags(item)
  merged.sort((a, b) => a.orderIndex - b.orderIndex)
  return merged
}

function logWarnings(warnings: ParseWarning[]): void {
  for (const warning of warnings) {
    console.warn(`[parse] ${warning.file}.md:${warning.line} — ${warning.message}`)
  }
}

function parseFiles(
  files: CachedSource[],
): { dataset: Omit<Dataset, 'files' | 'commitSha' | 'degraded' | 'message'>; warnings: number } {
  const contents = new Map(files.map((file) => [file.name, file.content]))
  const entries: ParsedWithMembership[] = []
  const notes: ParsedNote[] = []
  const unsafe: Dataset['unsafe'] = []
  const warnings: ParseWarning[] = []
  const seenUnsafe = new Set<string>()
  const seenNotes = new Set<string>()

  const names = files.map((file) => file.name)
  for (const [index, name] of names.entries()) {
    if (!isParsedFile(name)) continue
    const content = contents.get(name)
    if (content === undefined) continue
    const meta = FILE_BY_NAME.get(name)
    const label = meta?.label ?? labelForFile(name)
    const fileOrder = meta?.order ?? 5000 + index
    const base = fileOrder * 100_000

    if (name === UNSAFE_NAME) {
      const doc = parseDocument({
        file: name,
        fileLabel: UNSAFE_LABEL,
        text: content,
        allowBareTitles: true,
      })
      for (const site of doc.unsafe) {
        const key = `${site.sectionPath.join('\u001f')}\u001e${site.name}\u001e${site.url ?? ''}`
        if (seenUnsafe.has(key)) continue
        seenUnsafe.add(key)
        unsafe.push(site)
      }
      warnings.push(...doc.warnings)
      continue
    }

    const doc = parseDocument({ file: name, fileLabel: label, text: content })
    for (const item of doc.items) {
      entries.push({
        item,
        membership: {
          file: name,
          fileLabel: label,
          sectionPath: item.sectionPath,
          orderIndex: base + item.orderIndex,
        },
      })
    }
    for (const note of doc.notes) {
      const key = `${note.sectionPath.join('\u001f')}\u001e${note.text}`
      if (seenNotes.has(key)) continue
      seenNotes.add(key)
      notes.push({ ...note, orderIndex: base + note.orderIndex })
    }
    warnings.push(...doc.warnings)
  }

  logWarnings(warnings)
  const items = mergeItems(entries)
  return {
    dataset: { items, notes, unsafe },
    warnings: warnings.length,
  }
}

async function performSync(db: Db, force: boolean): Promise<SyncResult> {
  const started = Date.now()
  setSyncStart(db)
  const cached = getFileSources(db)
  const previousKeys = oldUrlKeys(db)
  const statusBefore = getStatus(db)
  const needsReparse = !statusBefore.datasetVersion?.startsWith(`${DATASET_FORMAT}:`)

  let apiNote: string | null = null
  let degraded = false

  const commit = await latestCommitSha()
  let commitSha: string | null = null
  if (commit.ok && commit.data) {
    commitSha = commit.data
  } else if (commit.error) {
    apiNote = commit.rateLimited
      ? 'GitHub API rate limit reached; used conditional raw requests instead.'
      : `GitHub API unavailable (${commit.error}); used conditional raw requests instead.`
    degraded = true
    console.warn(`[sync] ${apiNote}`)
  }

  // Fast path: the latest docs commit is already indexed. This costs one API
  // request and no raw fetches.
  if (
    !force &&
    !needsReparse &&
    commitSha !== null &&
    commitSha === statusBefore.commitSha &&
    hasData(db)
  ) {
    const now = new Date().toISOString()
    const duration = Date.now() - started
    db.prepare(
      `UPDATE sync_state
       SET status = 'idle', last_success_at = ?, last_attempt_at = ?, message = 'Up to date',
           duration_ms = ?, degraded = 0
       WHERE id = 1`,
    ).run(now, now, duration)
    return {
      ok: true,
      upToDate: true,
      added: 0,
      removed: 0,
      changedFiles: 0,
      durationMs: duration,
      message: 'Up to date',
      status: getStatus(db),
    }
  }

  let remote: RemoteFile[] | null = null
  if (commitSha) {
    const listing = await listDocs(commitSha)
    if (listing.ok && listing.data) {
      remote = listing.data
    } else if (listing.error) {
      apiNote = listing.rateLimited
        ? 'GitHub API rate limit reached; used the cached file list.'
        : `GitHub contents API unavailable (${listing.error}); used the cached file list.`
      degraded = true
      console.warn(`[sync] ${apiNote}`)
    }
  }

  const names = new Set<string>(
    (remote ? remote.map((file) => file.name) : staticFileNames()).filter(isParsedFile),
  )
  names.add(UNSAFE_NAME)
  for (const name of cached.keys()) if (isParsedFile(name)) names.add(name)

  const remoteSha = new Map<string, string | null>()
  for (const file of remote ?? []) remoteSha.set(file.name, file.sha)

  const orderedNames = Array.from(names).sort((a, b) => {
    if (a === UNSAFE_NAME) return 1
    if (b === UNSAFE_NAME) return -1
    const orderA = FILE_BY_NAME.get(a)?.order ?? 9000
    const orderB = FILE_BY_NAME.get(b)?.order ?? 9000
    return orderA - orderB || a.localeCompare(b)
  })

  const tasks: RemoteFile[] = []
  const skip = new Set<string>()
  for (const name of orderedNames) {
    const cache = cached.get(name)
    const sha = remoteSha.get(name)
    if (remote && !remoteSha.has(name) && cache) {
      // File was removed upstream. Drop it from the cache.
      skip.add(name)
      continue
    }
    if (sha && cache && cache.sha === sha && cache.content) {
      skip.add(name)
      continue
    }
    tasks.push({ name, sha: sha ?? null })
  }

  let fetchNote: string | null = null
  const outcomes = await mapLimit(tasks, 4, async (entry) => {
    const result = await fetchRaw(entry, cached.get(entry.name))
    if (result.note) fetchNote = result.note
    return { entry, result }
  })

  const nextFiles = new Map<string, CachedSource>()
  for (const name of orderedNames) {
    if (skip.has(name)) {
      const cachedFile = cached.get(name)
      if (cachedFile) nextFiles.set(name, cachedFile)
      continue
    }
    const cachedFile = cached.get(name)
    if (cachedFile) nextFiles.set(name, cachedFile)
  }

  let changedFiles = 0
  for (const { entry, result } of outcomes) {
    if (result.kind === 'fetched' && result.file) {
      nextFiles.set(entry.name, result.file)
      changedFiles += 1
    } else if (result.kind === 'missing' && !nextFiles.has(entry.name)) {
      console.warn(`[sync] ${result.note ?? `${entry.name}.md missing upstream`}`)
    }
  }

  // Remove files that disappeared from the remote listing.
  if (remote) {
    for (const name of Array.from(nextFiles.keys())) {
      if (!remoteSha.has(name) && name !== INDEX_NAME && name !== UNSAFE_NAME) {
        nextFiles.delete(name)
        changedFiles += 1
      }
    }
  }

  const currentFiles = Array.from(nextFiles.values())
  if (currentFiles.length === 0) {
    throw new Error('No markdown files are available; keeping the last good snapshot.')
  }

  // Nothing was fetched and the parser format is current: stop before the
  // expensive full parse. This is the normal no-change path.
  if (changedFiles === 0 && hasData(db) && !needsReparse) {
    const now = new Date().toISOString()
    const duration = Date.now() - started
    db.prepare(
      `UPDATE sync_state
       SET status = 'idle', last_success_at = ?, last_attempt_at = ?, message = ?,
           commit_sha = ?, duration_ms = ?, degraded = ?
       WHERE id = 1`,
    ).run(
      now,
      now,
      apiNote ?? fetchNote ?? 'Up to date',
      commitSha ?? statusBefore.commitSha,
      duration,
      degraded || apiNote !== null ? 1 : 0,
    )
    return {
      ok: true,
      upToDate: true,
      added: 0,
      removed: 0,
      changedFiles: 0,
      durationMs: duration,
      message: apiNote ?? fetchNote ?? 'Up to date',
      status: getStatus(db),
    }
  }

  const parsed = parseFiles(currentFiles)
  if (parsed.dataset.items.length === 0 && previousKeys.size > 0) {
    throw new Error('Parsed dataset was empty; keeping the last good snapshot.')
  }

  const nextKeys = new Set(parsed.dataset.items.map((item) => item.urlKey))
  let added = 0
  let removed = 0
  for (const key of nextKeys) if (!previousKeys.has(key)) added += 1
  for (const key of previousKeys) if (!nextKeys.has(key)) removed += 1

  if (changedFiles === 0 && added === 0 && removed === 0 && hasData(db) && !needsReparse) {
    const now = new Date().toISOString()
    const duration = Date.now() - started
    db.prepare(
      `UPDATE sync_state
       SET status = 'idle', last_success_at = ?, last_attempt_at = ?, message = ?,
           commit_sha = ?, duration_ms = ?, degraded = ?
       WHERE id = 1`,
    ).run(
      now,
      now,
      apiNote ?? fetchNote ?? 'Up to date',
      commitSha ?? statusBefore.commitSha,
      duration,
      degraded || apiNote !== null ? 1 : 0,
    )
    return {
      ok: true,
      upToDate: true,
      added: 0,
      removed: 0,
      changedFiles: 0,
      durationMs: duration,
      message: apiNote ?? fetchNote ?? 'Up to date',
      status: getStatus(db),
    }
  }

  const pieces: string[] = []
  if (added > 0) pieces.push(`${added.toLocaleString()} link${added === 1 ? '' : 's'} added`)
  if (removed > 0) pieces.push(`${removed.toLocaleString()} removed`)
  if (pieces.length === 0) {
    pieces.push(
      needsReparse
        ? `Rebuilt index (${DATASET_FORMAT})`
        : changedFiles > 0
          ? `Refreshed ${changedFiles} file${changedFiles === 1 ? '' : 's'}`
          : 'No link changes',
    )
  }
  let message = pieces.join(', ')
  if (apiNote) message += ` — ${apiNote}`

  const dataset: Dataset = {
    ...parsed.dataset,
    files: currentFiles.map((file) => ({
      ...file,
      fetchedAt: file.fetchedAt || new Date().toISOString(),
      isUnsafe: file.name === UNSAFE_NAME,
    })),
    commitSha: commitSha ?? statusBefore.commitSha,
    degraded: degraded || apiNote !== null,
    message,
  }

  replaceDataset(db, dataset, Date.now() - started)
  const duration = Date.now() - started
  console.log(
    `[sync] ${message} (${changedFiles} files fetched, ${parsed.warnings} parse warnings, ${duration} ms)`,
  )

  return {
    ok: true,
    upToDate: added === 0 && removed === 0,
    added,
    removed,
    changedFiles,
    durationMs: duration,
    message,
    status: getStatus(db),
  }
}

let active: Promise<SyncResult> | null = null

function failureResult(db: Db, error: unknown, durationMs: number): SyncResult {
  const message =
    error instanceof Error && error.message
      ? error.message
      : 'Sync failed unexpectedly. The last good snapshot is still being served.'
  setSyncFailure(db, message, durationMs)
  console.error('[sync] failed:', error)
  return {
    ok: false,
    upToDate: false,
    added: 0,
    removed: 0,
    changedFiles: 0,
    durationMs,
    message,
    status: getStatus(db),
  }
}

/** Run a sync. Concurrent calls share the in-flight run. Never throws. */
export function runSync(db: Db, options: { force?: boolean } = {}): Promise<SyncResult> {
  if (active) return active
  const started = Date.now()
  active = performSync(db, options.force ?? false)
    .catch((error: unknown) => failureResult(db, error, Date.now() - started))
    .finally(() => {
      active = null
    })
  return active
}

export function isSyncing(): boolean {
  return active !== null
}

export function shouldSyncOnStart(db: Db): boolean {
  if (!hasData(db)) return true
  const interval = config.syncIntervalMinutes * 60_000
  return Date.now() - getLastAttemptMs(db) >= interval
}

export function startScheduler(db: Db): () => void {
  const timer = setInterval(
    () => {
      void runSync(db).then((result) => {
        if (!result.ok) {
          console.warn(`[sync] scheduled sync failed: ${result.message}`)
        }
      })
    },
    config.syncIntervalMinutes * 60_000,
  )
  timer.unref()
  return () => clearInterval(timer)
}

