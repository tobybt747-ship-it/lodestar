import type {
  ItemFlag,
  LinkRef,
  ParsedDocument,
  ParsedItem,
  ParsedNote,
  ParsedUnsafeSite,
  ParseWarning,
} from '../shared/types.js'
import { canonicalUrl, dedupeKey, domainOf, resolveHref } from '../shared/url.js'
import { cleanHeading, cleanText, parseInline, takeLeadingFlags } from './inline.js'

const META_LABELS = new Set([
  'discord',
  'telegram',
  'github',
  'gitlab',
  'source',
  'sourcecode',
  'subreddit',
  'reddit',
  'status',
  'wiki',
  'docs',
  'documentation',
  'api',
  'guide',
  'note',
  'notes',
  'invite',
  'matrix',
  'irc',
  'x',
  'twitter',
  'bluesky',
  'bsky',
  'mastodon',
  'instagram',
  'youtube',
  'forum',
  'community',
  'site',
  'website',
  'releases',
  'repo',
  'repository',
  'download',
  'downloads',
  'changelog',
  'blog',
  'support',
  'contact',
  'faq',
  'mirror',
  'mirrors',
  'instance',
  'instances',
  'alternative',
  'alternatives',
  'translator',
  'extension',
])

interface ResolvedLink extends LinkRef {
  start: number
  end: number
}

interface Ctx {
  file: string
  fileLabel: string
}

const BULLET_RE = /^\s*[*+-]\s+(.*)$/
const HEADING_RE = /^(#{1,6})\s+(.+?)\s*$/
const NOTE_RE = /^\*{0,2}note\*{0,2}\s*[-–—:]\s*(.+)$/i

function bareUrlAt(text: string, start: number): { url: string; end: number } | null {
  const match = /https?:\/\/[^\s<>"'`]+/i.exec(text.slice(start))
  if (!match) return null
  const raw = match[0]
  let end = raw.length
  while (end > 0 && /[.,;:!?]$/.test(raw.slice(0, end))) end -= 1
  while (end > 0 && raw[end - 1] === ')' && raw.slice(0, end).split('(').length < raw.slice(0, end).split(')').length) {
    end -= 1
  }
  const url = resolveHref(raw.slice(0, end))
  if (!url) return null
  return { url, end: start + end }
}

function resolveLinks(content: string): ResolvedLink[] {
  const links: ResolvedLink[] = []
  const seen = new Set<string>()
  const push = (title: string, url: string, start: number, end: number): void => {
    const cleanTitle = cleanText(title)
    if (!cleanTitle) return
    const canonical = canonicalUrl(url)
    const key = dedupeKey(canonical)
    if (seen.has(key)) return
    seen.add(key)
    links.push({ title: cleanTitle, url: canonical, start, end })
  }

  for (const token of parseInline(content)) {
    if (token.type === 'link') {
      const url = resolveHref(token.dest)
      if (url) push(token.text, url, token.start, token.end)
      continue
    }
    if (token.type !== 'text') continue
    let offset = 0
    while (offset < token.text.length) {
      const found = /https?:\/\//i.exec(token.text.slice(offset))
      if (!found) break
      const relative = offset + found.index
      const before = token.text.slice(0, relative).trimEnd()
      if (before.endsWith('](')) {
        // A malformed markdown link such as `[Broken](https://…` (no closing
        // paren) is not a valid bare URL. Do not silently turn it into an item.
        offset = relative + found[0].length
        continue
      }
      const parsed = bareUrlAt(token.text, relative)
      if (!parsed) {
        offset = relative + found[0].length
        continue
      }
      push(domainOf(parsed.url), parsed.url, token.start + relative, token.start + parsed.end)
      offset = parsed.end
    }
  }
  return links
}

function findSeparator(content: string, from: number, links: ResolvedLink[]): number {
  let i = from
  while (i < content.length) {
    const active = links.find((link) => i >= link.start && i < link.end)
    if (active) {
      i = active.end
      continue
    }
    const slice = content.slice(i, i + 3)
    if (slice === ' - ' || slice === ' – ' || slice === ' — ') return i
    i += 1
  }
  return -1
}

function stripLinkMarkup(
  raw: string,
  links: ResolvedLink[],
  from: number,
  keepLabels: boolean,
  dropMeta = false,
): string {
  const inRange = links
    .filter((link) => link.end > from)
    .sort((a, b) => b.start - a.start)
  let out = raw.slice(from)
  for (const link of inRange) {
    const start = Math.max(0, link.start - from)
    const end = Math.max(start, link.end - from)
    if (start > out.length) continue
    const label = link.title.toLowerCase().replace(/[^a-z0-9]/g, '')
    const isMeta = dropMeta && (META_LABELS.has(label) || /^\d+$/.test(label))
    const replacement = isMeta ? '' : keepLabels ? link.title : ''
    out = out.slice(0, start) + replacement + out.slice(end)
  }
  return out
}

function tidyDescription(raw: string): string {
  let out = cleanText(raw)
  let previous = ''
  while (previous !== out) {
    previous = out
    out = out
      .replace(/^[\s/\\|,;:&+–—-]+/, '')
      .replace(/[\s/\\|,;:&+–—-]+$/, '')
      .replace(/^(?:or|and)\s+/i, '')
      .replace(/(?:\s*\/\s*)+/g, ' / ')
      .replace(/\s*\/\s*,\s*/g, ' / ')
      .replace(/\s*,\s*,+/g, ', ')
      .replace(/\s+/g, ' ')
      .trim()
  }
  if (!out || out === '/' || out === '-') return ''
  if (out.length > 520) {
    const cut = out.lastIndexOf(' ', 500)
    return `${out.slice(0, cut > 200 ? cut : 500)}…`
  }
  return out
}

function classifyExtra(
  link: ResolvedLink,
  separator: number,
  descStart: number,
): 'alias' | 'meta' {
  const label = link.title.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (/^\d+$/.test(label)) return 'alias'
  if (META_LABELS.has(label)) return 'meta'
  if (separator === -1) {
    return Number.isFinite(descStart) && link.start >= descStart ? 'meta' : 'alias'
  }
  if (link.start >= descStart) return 'meta'
  return 'alias'
}

function splitUnsafeNames(name: string): string[] {
  const parts = name
    .split(/\s*\/\s*|\s*,\s*|\s+or\s+/i)
    .map((part) => cleanText(part))
    .filter((part) => part.length > 1)
  return Array.from(new Set([cleanText(name), ...parts].filter(Boolean)))
}

interface ItemParseResult {
  item: ParsedItem | null
  unsafe: ParsedUnsafeSite | null
  warning: ParseWarning | null
}

function parseBullet(
  content: string,
  ctx: Ctx,
  sectionPath: string[],
  line: number,
  orderIndex: number,
  allowBareTitles: boolean,
): ItemParseResult {
  const leading = takeLeadingFlags(content)
  if (leading.redirect) {
    return { item: null, unsafe: null, warning: null }
  }
  if (/back to wiki index/i.test(leading.text)) {
    return { item: null, unsafe: null, warning: null }
  }

  const links = resolveLinks(leading.text)
  const firstLink = links[0]
  const prefixRaw = firstLink ? leading.text.slice(0, firstLink.start) : leading.text
  const prefix = cleanText(prefixRaw)
  const bareCandidate =
    allowBareTitles &&
    prefix.length > 1 &&
    !prefix.startsWith('[') &&
    (prefix.includes(' - ') || prefix.includes(' – ') || !firstLink)

  if (bareCandidate) {
    const sep = findSeparator(leading.text, 0, links)
    const nameRaw = sep === -1 ? cleanText(prefixRaw) : cleanText(leading.text.slice(0, sep))
    const name = nameRaw.replace(/^[-–—\s]+|[-–—\s]+$/g, '')
    if (!name) return { item: null, unsafe: null, warning: null }
    const descRaw = sep === -1 ? '' : stripLinkMarkup(leading.text, links, sep + 3, true, true)
    return {
      item: null,
      unsafe: {
        name,
        aliases: splitUnsafeNames(name),
        url: null,
        description: tidyDescription(descRaw),
        fileLabel: ctx.fileLabel,
        sectionPath,
        danger: true,
        informational: false,
        line,
      },
      warning: null,
    }
  }

  if (!firstLink) {
    const looksLikeLink = /\]\(|https?:\/\//i.test(leading.text)
    return {
      item: null,
      unsafe: null,
      warning: looksLikeLink
        ? { file: ctx.file, line, message: 'Bullet looks like a link but none could be parsed' }
        : null,
    }
  }

  const title = firstLink.title

  const separator = findSeparator(leading.text, firstLink.end, links)
  // With no ` - ` separator, an alias chain (`A or B`, `A / B`) has no
  // description. Once real words appear between links, the remainder is prose
  // and any links in it are inline metadata, not mirrors.
  let textBreak = Number.POSITIVE_INFINITY
  if (separator === -1) {
    let cursor = firstLink.end
    for (const link of links.slice(1)) {
      const gap = cleanText(leading.text.slice(cursor, link.start))
        .replace(/^(?:or|and)$/i, '')
        .replace(/[\s/\\|,;:&+–—-]+/g, '')
      if (gap.length > 0) {
        textBreak = cursor
        break
      }
      cursor = link.end
    }
  }
  const descStart = separator !== -1 ? separator + 3 : textBreak
  const descRaw = Number.isFinite(descStart)
    ? stripLinkMarkup(leading.text, links, descStart, true, true)
    : ''

  const aliases: LinkRef[] = []
  const extraLinks: LinkRef[] = []
  for (const link of links.slice(1)) {
    const kind = classifyExtra(link, separator, descStart)
    if (kind === 'alias') aliases.push({ title: link.title, url: link.url })
    else extraLinks.push({ title: link.title, url: link.url })
  }

  const flags: ItemFlag[] = []
  if (leading.web) flags.push('web')
  if (leading.starred) flags.push('starred')
  if (leading.featured) flags.push('featured')

  const description = tidyDescription(descRaw)
  const url = canonicalUrl(firstLink.url)

  if (allowBareTitles) {
    // Everything in unsafe.md is treated as a blocklist entry, including the
    // few informational "fake site list" links.
    return {
      item: null,
      unsafe: {
        name: title,
        aliases: splitUnsafeNames(title),
        url,
        description,
        fileLabel: ctx.fileLabel,
        sectionPath,
        danger: false,
        informational: true,
        line,
      },
      warning: null,
    }
  }

  return {
    item: {
      url,
      urlKey: dedupeKey(url),
      title,
      description,
      file: ctx.file,
      fileLabel: ctx.fileLabel,
      sectionPath,
      flags,
      aliases,
      links: extraLinks,
      orderIndex,
      line,
    },
    unsafe: null,
    warning: null,
  }
}

function stripFrontmatter(text: string): { body: string; frontmatter: string | null; offset: number } {
  if (!text.startsWith('---')) return { body: text, frontmatter: null, offset: 0 }
  const lines = text.split(/\r?\n/)
  if (lines[0]?.trim() !== '---') return { body: text, frontmatter: null, offset: 0 }
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i]?.trim() === '---') {
      return {
        body: lines.slice(i + 1).join('\n'),
        frontmatter: lines.slice(1, i).join('\n'),
        offset: i + 1,
      }
    }
  }
  return { body: text, frontmatter: null, offset: 0 }
}

export interface ParseDocumentOptions {
  file: string
  fileLabel: string
  text: string
  allowBareTitles?: boolean
}

/** Parse one FMHY category markdown file deterministically, line by line. */
export function parseDocument(options: ParseDocumentOptions): ParsedDocument {
  const ctx: Ctx = {
    file: options.file,
    fileLabel: options.fileLabel,
  }
  const { body, offset } = stripFrontmatter(options.text)
  const lines = body.split(/\r?\n/)
  const items: ParsedItem[] = []
  const notes: ParsedNote[] = []
  const unsafe: ParsedUnsafeSite[] = []
  const warnings: ParseWarning[] = []
  const headings: Array<{ level: number; label: string }> = []
  let orderIndex = 0
  let inFence = false

  const sectionPath = (): string[] => [ctx.fileLabel, ...headings.map((h) => h.label)]

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i] ?? ''
    const line = i + 1 + offset
    const fence = raw.trimStart()
    if (fence.startsWith('```') || fence.startsWith('~~~')) {
      inFence = !inFence
      continue
    }
    if (inFence) continue

    const headingMatch = HEADING_RE.exec(raw)
    if (headingMatch) {
      const level = headingMatch[1]?.length ?? 1
      const label = cleanHeading(headingMatch[2] ?? '')
      if (label) {
        while (headings.length > 0 && (headings[headings.length - 1]?.level ?? 0) >= level) {
          headings.pop()
        }
        headings.push({ level, label })
      }
      continue
    }

    const bullet = BULLET_RE.exec(raw)
    if (!bullet) continue
    const content = bullet[1] ?? ''
    if (!content || content.startsWith('***')) continue

    const leading = takeLeadingFlags(content)
    const noteMatch = NOTE_RE.exec(leading.text)
    if (noteMatch) {
      const noteBody = noteMatch[1] ?? ''
      const noteText = tidyDescription(
        stripLinkMarkup(noteBody, resolveLinks(noteBody), 0, true, true),
      )
      if (noteText) {
        notes.push({
          file: ctx.file,
          fileLabel: ctx.fileLabel,
          sectionPath: sectionPath(),
          text: noteText,
          line,
          orderIndex,
        })
        orderIndex += 1
      }
      continue
    }

    const result = parseBullet(
      content,
      ctx,
      sectionPath(),
      line,
      orderIndex,
      options.allowBareTitles ?? false,
    )
    if (result.warning) warnings.push(result.warning)
    if (result.item) {
      items.push(result.item)
      orderIndex += 1
    }
    if (result.unsafe) {
      unsafe.push(result.unsafe)
      orderIndex += 1
    }
  }

  return { file: ctx.file, fileLabel: ctx.fileLabel, items, notes, unsafe, warnings }
}
