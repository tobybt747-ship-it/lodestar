import type {
  LinkRef,
  ParsedNote,
  ParsedUnsafeSite,
  TagRef,
} from '../shared/types.js'

export interface Membership {
  file: string
  fileLabel: string
  sectionPath: string[]
  orderIndex: number
}

export interface MergedItem {
  url: string
  urlKey: string
  title: string
  description: string
  file: string
  fileLabel: string
  flags: Array<'web' | 'starred' | 'featured'>
  aliases: LinkRef[]
  links: LinkRef[]
  orderIndex: number
  memberships: Membership[]
  tags: TagRef[]
}

export interface FileCacheEntry {
  name: string
  content: string
  etag: string | null
  lastModified: string | null
  sha: string | null
  fetchedAt: string
  isUnsafe: boolean
}

/** Bump when the parser/derivation changes so cached markdown is reparsed. */
export const DATASET_FORMAT = 'p8'

export interface Dataset {
  items: MergedItem[]
  notes: ParsedNote[]
  unsafe: ParsedUnsafeSite[]
  files: FileCacheEntry[]
  commitSha: string | null
  degraded: boolean
  message: string
}
