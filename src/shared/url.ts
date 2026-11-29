/** URL canonicalisation and domain helpers shared by parser and browser. */

const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'gbraid',
  'wbraid',
  'msclkid',
  'yclid',
  'igshid',
  'mc_cid',
  'mc_eid',
  'ref_src',
  'ref_url',
  'source',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'utm_name',
  'utm_reader',
  'utm_referrer',
  'utm_social',
  'utm_social-type',
  'spm',
  'scm',
  'si',
])

export const DOCS_BASE = 'https://github.com/fmhy/edit/blob/main/docs/'
export const FMHY_SITE = 'https://fmhy.net/'

export function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value)
}

/**
 * Resolve a markdown href against a base. Internal links are only accepted for
 * the landing page (where they are resolved against fmhy.net) because category
 * files use internal links for navigation, not for directory entries.
 */
export function resolveHref(
  href: string,
  options: { base?: string | undefined; allowInternal?: boolean | undefined } = {},
): string | null {
  const raw = href.trim().replace(/^<|>$/g, '').replace(/\\/g, '')
  if (!raw || raw.startsWith('#') || raw.startsWith('data:')) return null
  if (/^(mailto|javascript|tel|magnet):/i.test(raw)) return null
  if (raw.startsWith('//')) return `https:${raw}`

  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw)
      if (!url.hostname || !url.hostname.includes('.')) return null
      return url.toString()
    } catch {
      return null
    }
  }

  if (/^www\./i.test(raw)) return resolveHref(`https://${raw}`, options)

  if (!options.allowInternal) return null

  const base = options.base ?? FMHY_SITE
  try {
    const url = new URL(raw, base)
    if (!/^https?:$/.test(url.protocol)) return null
    return url.toString()
  } catch {
    return null
  }
}

/** Lowercase host, strip `www.`, drop tracking params and normalise slashes. */
export function canonicalUrl(raw: string): string {
  try {
    const url = new URL(raw)
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, '')
    url.protocol = url.protocol.toLowerCase()
    url.hash = url.hash === '#' ? '' : url.hash

    const kept: Array<[string, string]> = []
    url.searchParams.forEach((value, key) => {
      if (!TRACKING_PARAMS.has(key.toLowerCase()) && !key.toLowerCase().startsWith('utm_')) {
        kept.push([key, value])
      }
    })
    kept.sort(([a], [b]) => a.localeCompare(b))
    url.search = ''
    for (const [key, value] of kept) url.searchParams.append(key, value)

    let pathname = url.pathname
    if (pathname.length > 1) pathname = pathname.replace(/\/+$/, '')
    url.pathname = pathname || '/'

    let out = url.toString()
    out = out.replace(/\/$/, '')
    return out
  } catch {
    return raw.trim()
  }
}

export function dedupeKey(raw: string): string {
  return canonicalUrl(raw).toLowerCase()
}

export function domainOf(raw: string): string {
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ''
  }
}

export function originOf(raw: string): string | null {
  try {
    const url = new URL(raw)
    if (!/^https?:$/.test(url.protocol)) return null
    return url.origin
  } catch {
    return null
  }
}

export function tldOf(domain: string): string {
  const parts = domain.split('.').filter(Boolean)
  if (parts.length < 2) return ''
  const last = parts[parts.length - 1] ?? ''
  const second = parts[parts.length - 2] ?? ''
  return ['co', 'com', 'net', 'org', 'gov', 'edu', 'ac'].includes(second)
    ? `${second}.${last}`
    : last
}

export function normaliseToken(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

/**
 * Does a host belong to an unsafe entry? Compares dot-labels against tokens so
 * `steamunlocked.net` matches `steamunlocked` but `notsteamunlocked.com` does
 * not silently match a different token in the middle of a label.
 */
export function hostMatchesToken(host: string, token: string): boolean {
  if (!host || token.length < 4) return false
  const cleanHost = host.toLowerCase().replace(/^www\./, '')
  const labels = cleanHost.split('.').filter(Boolean)
  // Exact label/full-host matches only. Fuzzy matching here would flag
  // qBittorrent for the BitTorrent blocklist entry, ProtectedText for
  // "Protected", and similar substring collisions.
  if (normaliseToken(cleanHost) === token) return true
  return labels.some((label) => normaliseToken(label) === token)
}
