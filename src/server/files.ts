import type { FileMeta } from '../shared/types.js'

/**
 * Static fallback for the docs file list. The live list is refreshed from the
 * GitHub contents API, but this keeps first-run and offline operation working.
 * Order and labels mirror docs/.vitepress/shared.ts (the site sidebar).
 */
export const FILE_META: FileMeta[] = [
  { name: 'privacy', label: 'Adblocking / Privacy', group: 'Wiki', order: 10 },
  { name: 'ai', label: 'Artificial Intelligence', group: 'Wiki', order: 20 },
  { name: 'video', label: 'Movies / TV / Anime', group: 'Wiki', order: 30 },
  { name: 'audio', label: 'Music / Podcasts / Radio', group: 'Wiki', order: 40 },
  { name: 'gaming', label: 'Gaming / Emulation', group: 'Wiki', order: 50 },
  { name: 'reading', label: 'Books / Comics / Manga', group: 'Wiki', order: 60 },
  { name: 'downloading', label: 'Downloading', group: 'Wiki', order: 70 },
  { name: 'torrenting', label: 'Torrenting', group: 'Wiki', order: 80 },
  { name: 'educational', label: 'Educational', group: 'Wiki', order: 90 },
  { name: 'mobile', label: 'Android / iOS', group: 'Wiki', order: 100 },
  { name: 'linux-macos', label: 'Linux / macOS', group: 'Wiki', order: 110 },
  { name: 'non-english', label: 'Non-English', group: 'Wiki', order: 120 },
  { name: 'misc', label: 'Miscellaneous', group: 'Wiki', order: 130 },
  { name: 'system-tools', label: 'System Tools', group: 'Tools', order: 200 },
  { name: 'file-tools', label: 'File Tools', group: 'Tools', order: 210 },
  { name: 'internet-tools', label: 'Internet Tools', group: 'Tools', order: 220 },
  { name: 'social-media-tools', label: 'Social Media Tools', group: 'Tools', order: 230 },
  { name: 'text-tools', label: 'Text Tools', group: 'Tools', order: 240 },
  { name: 'gaming-tools', label: 'Gaming Tools', group: 'Tools', order: 250 },
  { name: 'image-tools', label: 'Image Tools', group: 'Tools', order: 260 },
  { name: 'video-tools', label: 'Video Tools', group: 'Tools', order: 270 },
  { name: 'developer-tools', label: 'Developer Tools', group: 'Tools', order: 280 },
  { name: 'storage', label: 'Storage', group: 'More', order: 300 },
  { name: 'beginners-guide', label: 'Beginners Guide', group: 'More', order: 310 },
  { name: 'feedback', label: 'Community Feedback', group: 'More', order: 320 },
  { name: 'sandbox', label: 'Sandbox', group: 'More', order: 330 },
  { name: 'startpage', label: 'Startpage', group: 'More', order: 340 },
]

export const FILE_BY_NAME = new Map(FILE_META.map((file) => [file.name, file]))

export const UNSAFE_LABEL = 'Unsafe / Avoid'

/**
 * Site pages that are not link categories. index.md drives the local Start
 * Here page in the client; it must never become outbound fmhy.net links.
 */
const SKIP_FILES = new Set(['feedback', 'posts', 'startpage', 'index'])

export function isParsedFile(name: string): boolean {
  return !SKIP_FILES.has(name)
}

export function labelForFile(name: string): string {
  const meta = FILE_BY_NAME.get(name)
  if (meta) return meta.label
  return name
    .split('-')
    .map((part) => (part ? part[0]?.toUpperCase() + part.slice(1) : part))
    .join(' ')
}
