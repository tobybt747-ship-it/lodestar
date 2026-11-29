import type { TagDef, TagRef } from '../shared/types.js'
import type { MergedItem } from './model.js'

export const TAG_DEFS: TagDef[] = [
  {
    id: 'open-source',
    label: 'Open source',
    description: 'Source code is available under an open licence.',
  },
  {
    id: 'self-hosted',
    label: 'Self-hosted',
    description: 'Can be run on your own machine or server.',
  },
  {
    id: 'requires-account',
    label: 'Account',
    description: 'Signing up or logging in is required.',
  },
  {
    id: 'paid',
    label: 'Paid',
    description: 'Has a paywall, subscription or paid tier.',
  },
  {
    id: 'extension',
    label: 'Extension',
    description: 'Browser extension, add-on or userscript.',
  },
  {
    id: 'android',
    label: 'Android',
    description: 'Android app or APK.',
  },
  {
    id: 'subreddit',
    label: 'Subreddit',
    description: 'A Reddit community rather than a standalone site.',
  },
  {
    id: 'tool',
    label: 'Tool',
    description: 'Software, a utility or a service you use to do something.',
  },
  {
    id: 'content',
    label: 'Content',
    description: 'A place to consume media, reading or games.',
  },
]

const TAG_ORDER = new Map(TAG_DEFS.map((tag, index) => [tag.id, index]))

const CONTENT_FILES = new Set([
  'video',
  'audio',
  'reading',
  'gaming',
  'downloading',
  'torrenting',
])

interface Rule {
  id: string
  confidence: number
  test: (haystack: string, item: MergedItem) => boolean
}

const RULES: Rule[] = [
  {
    id: 'open-source',
    confidence: 0.94,
    test: (haystack, item) =>
      /\bgithub\.com\/|\bgitlab\.com\/|\bcodeberg\.org\/|\bsourceforge\.net\//i.test(item.url) ||
      /\bopen[-\s]?source\b|\bfoss\b|\bsource code\b|\bself-buildable\b/i.test(haystack),
  },
  {
    id: 'self-hosted',
    confidence: 0.88,
    test: (haystack) =>
      /\bself[-\s]?host(?:ed|ing)?\b|\bselfhost\b|\bdocker\b|\bhomelab\b|\bkubernetes\b|\bportainer\b|\bunraid\b/i.test(
        haystack,
      ),
  },
  {
    id: 'requires-account',
    confidence: 0.9,
    test: (haystack) =>
      /\brequires?\s+(?:an?\s+)?(?:account|sign[-\s]?up|login|registration)\b|\bsign[-\s]?up required\b|\baccount required\b|\blogin required\b|\bregister(?:ation)? required\b|\bcreate an account\b|\brequires? (?:a )?free account\b/i.test(
        haystack,
      ),
  },
  {
    id: 'paid',
    confidence: 0.82,
    test: (haystack) =>
      /\bpaywall\b|\brequires?\s+(?:a\s+)?(?:paid\s+)?subscription\b|\bsubscription required\b|\bpaid (?:version|tier|plan|account)\b|\bpremium (?:version|tier|plan|account)\b|\bfreemium\b|\brequires payment\b|\$\s?\d/i.test(
        haystack,
      ),
  },
  {
    id: 'extension',
    confidence: 0.92,
    test: (haystack, item) =>
      /\bbrowser extension\b|\bextension\b|\badd-?on\b|\buserscript\b|\btampermonkey\b|\bgreasyfork\b/i.test(
        haystack,
      ) ||
      /chrome\.google\.com\/webstore|addons\.mozilla\.org|microsoftedge\.microsoft\.com\/addons/i.test(
        item.url,
      ),
  },
  {
    id: 'android',
    confidence: 0.93,
    test: (haystack, item) =>
      /\bapk\b|\bandroid\b|\bf-droid\b|\bfdroid\b|\bplay store\b|\bgoogle play\b/i.test(haystack) ||
      /play\.google\.com|f-droid\.org|aptoide\.com|apkpure\.com/i.test(item.url),
  },
  {
    id: 'subreddit',
    confidence: 0.99,
    test: (haystack, item) =>
      /reddit\.com\/r\//i.test(item.url) || /^r\/[a-z0-9_]+$/i.test(item.title),
  },
]

const TOOL_RE =
  /\b(?:tool|toolkit|app|client|software|manager|editor|converter|downloader|generator|player|extension|add-?on|userscript|cli|api|library|framework|script|utility|plugin|bot)\b/i

function fileLabelText(item: MergedItem): string {
  return item.memberships.map((membership) => membership.sectionPath.join(' ')).join(' ')
}

/** Derive subtle, filterable tags. Tags are never the primary taxonomy. */
export function deriveTags(item: MergedItem): TagRef[] {
  const haystack = [
    item.title,
    item.description,
    fileLabelText(item),
    ...item.aliases.map((link) => link.title),
    ...item.links.map((link) => link.title),
  ].join(' ')

  const tags: TagRef[] = []
  for (const rule of RULES) {
    if (rule.test(haystack, item)) tags.push({ id: rule.id, confidence: rule.confidence })
  }

  const hasToolSignal = TOOL_RE.test(haystack)
  const file = item.memberships[0]?.file ?? item.file
  if (hasToolSignal) {
    tags.push({ id: 'tool', confidence: 0.72 })
  } else if (CONTENT_FILES.has(file)) {
    tags.push({ id: 'content', confidence: 0.52 })
  }

  const seen = new Set<string>()
  return tags
    .filter((tag) => {
      if (seen.has(tag.id)) return false
      seen.add(tag.id)
      return true
    })
    .sort((a, b) => (TAG_ORDER.get(a.id) ?? 99) - (TAG_ORDER.get(b.id) ?? 99))
}

export function visibleTags(tags: TagRef[], limit = 3): TagRef[] {
  return tags.filter((tag) => tag.confidence >= 0.55).slice(0, limit)
}
