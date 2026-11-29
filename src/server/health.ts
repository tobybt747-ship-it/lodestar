import type { SiteCheck, SiteHealth } from '../shared/types.js'

const CHECK_TIMEOUT_MS = 8_000

export function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  const isIpv6 = host.includes(':')
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '::1' ||
    (isIpv6 &&
      (host.startsWith('fc') ||
        host.startsWith('fd') ||
        host.startsWith('fe80:') ||
        host.includes('::ffff:127.')))
  ) {
    return true
  }

  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!match) return false
  const a = Number(match[1])
  const b = Number(match[2])
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  )
}

export function classifyStatus(status: number): { status: SiteHealth; detail: string } {
  if (status >= 200 && status < 400) {
    return { status: 'up', detail: `The server answered with HTTP ${status}.` }
  }
  if (status === 401 || status === 403 || status === 407 || status === 429) {
    return {
      status: 'unknown',
      detail: `The server answered with HTTP ${status}, but restricts automated checks or rate-limits visitors.`,
    }
  }
  if (status === 404 || status === 410) {
    return {
      status: 'down',
      detail: `The link returns HTTP ${status}; the page or site may have moved or disappeared.`,
    }
  }
  if (status >= 500) {
    return { status: 'down', detail: `The site returned a server error (HTTP ${status}).` }
  }
  if (status >= 400) {
    return {
      status: 'unknown',
      detail: `The server answered with HTTP ${status}; it is reachable but the page is not clearly usable.`,
    }
  }
  return { status: 'unknown', detail: `The server returned an unusual HTTP ${status} response.` }
}

function errorCode(error: unknown): string {
  if (typeof error !== 'object' || error === null) return ''
  const record = error as Record<string, unknown>
  const cause = record.cause
  if (typeof cause === 'object' && cause !== null) {
    const code = (cause as Record<string, unknown>).code
    if (typeof code === 'string') return code
  }
  const code = record.code
  return typeof code === 'string' ? code : ''
}

function classifyError(error: unknown): { status: SiteHealth; detail: string } {
  const name = error instanceof Error ? error.name : ''
  const code = errorCode(error)
  if (name === 'TimeoutError' || name === 'AbortError' || code === 'ETIMEDOUT') {
    return {
      status: 'unknown',
      detail: 'The check timed out. The site may be slow, blocking automated requests, or unreachable.',
    }
  }
  if (code === 'ECONNREFUSED') {
    return { status: 'down', detail: 'The connection was refused. The host is not accepting HTTP connections.' }
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return {
      status: 'unknown',
      detail: 'DNS lookup failed. The site may be down, or this machine may be offline.',
    }
  }
  if (code.startsWith('CERT_') || code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' || code === 'EPROTO') {
    return {
      status: 'unknown',
      detail: 'The TLS certificate or protocol could not be verified from this machine.',
    }
  }
  if (code === 'ECONNRESET' || code === 'EHOSTUNREACH' || code === 'ENETUNREACH') {
    return {
      status: 'unknown',
      detail: `The network check could not complete (${code}).`,
    }
  }
  return {
    status: 'unknown',
    detail: 'Could not determine reachability from this machine. The site may block automated checks.',
  }
}

export async function checkSite(rawUrl: string): Promise<SiteCheck> {
  const checkedAt = new Date().toISOString()
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return {
      status: 'unknown',
      httpStatus: null,
      latencyMs: 0,
      detail: 'The entry is not a valid absolute URL.',
      checkedAt,
    }
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return {
      status: 'unknown',
      httpStatus: null,
      latencyMs: 0,
      detail: 'Only http(s) links can be checked.',
      checkedAt,
    }
  }
  if (isPrivateHostname(url.hostname)) {
    return {
      status: 'unknown',
      httpStatus: null,
      latencyMs: 0,
      detail: 'Local and private-network addresses are not checked.',
      checkedAt,
    }
  }

  const started = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      cache: 'no-store',
      headers: {
        accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        range: 'bytes=0-1024',
        'user-agent': 'Lodestar/1.0 (+local availability check)',
      },
      signal: controller.signal,
    })
    const latencyMs = Date.now() - started
    // We only need the response headers. Close the body so large pages do not
    // download while the panel is open.
    try {
      await response.body?.cancel()
    } catch {
      // Body already closed or not cancelable.
    }
    const classified = classifyStatus(response.status)
    return {
      ...classified,
      httpStatus: response.status,
      latencyMs,
      checkedAt,
    }
  } catch (error) {
    const classified = classifyError(error)
    return {
      ...classified,
      httpStatus: null,
      latencyMs: Date.now() - started,
      checkedAt,
    }
  } finally {
    clearTimeout(timer)
  }
}
