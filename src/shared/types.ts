/** Shared types used by the parser, server and React client. */

export type ItemFlag = 'web' | 'starred' | 'featured'

export interface LinkRef {
  title: string
  url: string
}

export interface TagRef {
  id: string
  confidence: number
}

export interface TagDef {
  id: string
  label: string
  description: string
}

export interface ParsedItem {
  url: string
  urlKey: string
  title: string
  description: string
  file: string
  fileLabel: string
  sectionPath: string[]
  flags: ItemFlag[]
  aliases: LinkRef[]
  links: LinkRef[]
  orderIndex: number
  line: number
}

export interface ParsedNote {
  file: string
  fileLabel: string
  sectionPath: string[]
  text: string
  line: number
  orderIndex: number
}

export interface ParsedUnsafeSite {
  name: string
  aliases: string[]
  url: string | null
  description: string
  fileLabel: string
  sectionPath: string[]
  danger: boolean
  informational: boolean
  line: number
}

export interface ParsedDocument {
  file: string
  fileLabel: string
  items: ParsedItem[]
  notes: ParsedNote[]
  unsafe: ParsedUnsafeSite[]
  warnings: ParseWarning[]
}

export interface ParseWarning {
  file: string
  line: number
  message: string
}

/** Compact item shape sent to the browser. One row per canonical URL. */
export interface ApiItem {
  id: number
  url: string
  title: string
  desc: string
  file: string
  fileLabel: string
  sections: string[][]
  tags: TagRef[]
  flags: ItemFlag[]
  aliases: LinkRef[]
  links: LinkRef[]
  order: number
  unsafe: string | null
}

export interface CategoryNode {
  path: string[]
  label: string
  file: string
  group: string
  count: number
  directCount: number
  notes: number
  children: CategoryNode[]
}

export interface ApiNote {
  id: number
  path: string[]
  text: string
  file: string
}

export interface ApiUnsafeSite {
  id: number
  name: string
  aliases: string[]
  url: string | null
  description: string
  section: string[]
  danger: boolean
  informational: boolean
}

export interface SyncStatus {
  status: 'idle' | 'syncing' | 'error'
  lastSyncAt: string | null
  lastAttemptAt: string | null
  message: string | null
  degraded: boolean
  itemCount: number
  unsafeCount: number
  fileCount: number
  commitSha: string | null
  datasetVersion: string | null
  durationMs: number | null
}

export interface SyncResult {
  ok: boolean
  upToDate: boolean
  added: number
  removed: number
  changedFiles: number
  durationMs: number
  message: string
  status: SyncStatus
}

export interface Bootstrap {
  items: ApiItem[]
  categories: CategoryNode[]
  notes: ApiNote[]
  tags: TagDef[]
  status: SyncStatus
  unsafeTokenCount: number
  generatedAt: string
}

export interface UnsafePayload {
  sites: ApiUnsafeSite[]
  status: SyncStatus
}

export type SiteHealth = 'up' | 'down' | 'unknown'

export interface SiteCheck {
  status: SiteHealth
  httpStatus: number | null
  latencyMs: number
  detail: string
  checkedAt: string
}

export interface FileMeta {
  name: string
  label: string
  group: string
  order: number
}
