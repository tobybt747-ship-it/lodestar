import type {
  Bootstrap,
  SiteCheck,
  SyncResult,
  SyncStatus,
  UnsafePayload,
} from '../../shared/types'

export const isStaticMode = import.meta.env.VITE_STATIC_DATA === '1'

export class ApiError extends Error {
  readonly status: number
  readonly syncStatus: SyncStatus | null

  constructor(message: string, status: number, syncStatus: SyncStatus | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.syncStatus = syncStatus
  }
}

async function readJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T
  } catch {
    throw new ApiError('The server returned an unreadable response.', response.status)
  }
}

async function readStatic<T>(file: string, signal?: AbortSignal): Promise<T> {
  const init: RequestInit = {
    cache: 'no-store',
    headers: { accept: 'application/json' },
  }
  if (signal) init.signal = signal
  const response = await fetch(file, init)
  if (!response.ok) {
    throw new ApiError(`The static data file ${file} could not be loaded.`, response.status)
  }
  return readJson<T>(response)
}

export async function fetchBootstrap(signal?: AbortSignal): Promise<Bootstrap> {
  if (isStaticMode) return readStatic<Bootstrap>('/data/bootstrap.json', signal)

  const init: RequestInit = {
    cache: 'no-store',
    headers: { accept: 'application/json' },
  }
  if (signal) init.signal = signal
  const response = await fetch('/api/bootstrap', init)
  if (!response.ok) {
    const body = await readJson<{ error?: string; status?: SyncStatus }>(response)
    throw new ApiError(
      body.error ?? `Could not load the index (HTTP ${response.status}).`,
      response.status,
      body.status ?? null,
    )
  }
  return readJson<Bootstrap>(response)
}

export async function fetchStatus(signal?: AbortSignal): Promise<SyncStatus> {
  if (isStaticMode) return readStatic<SyncStatus>('/data/status.json', signal)

  const init: RequestInit = { cache: 'no-store' }
  if (signal) init.signal = signal
  const response = await fetch('/api/status', init)
  if (!response.ok) throw new ApiError('Could not read sync status.', response.status)
  return readJson<SyncStatus>(response)
}

export async function fetchUnsafe(signal?: AbortSignal): Promise<UnsafePayload> {
  if (isStaticMode) return readStatic<UnsafePayload>('/data/unsafe.json', signal)

  const init: RequestInit = { cache: 'no-store' }
  if (signal) init.signal = signal
  const response = await fetch('/api/unsafe', init)
  if (!response.ok) throw new ApiError('Could not load the unsafe blocklist.', response.status)
  return readJson<UnsafePayload>(response)
}

export async function fetchSiteCheck(url: string, signal?: AbortSignal): Promise<SiteCheck> {
  const init: RequestInit = { cache: 'no-store' }
  if (signal) init.signal = signal
  const response = await fetch(`/api/check?url=${encodeURIComponent(url)}`, init)
  if (!response.ok) throw new ApiError('The reachability check could not run.', response.status)
  return readJson<SiteCheck>(response)
}

export async function requestSync(signal?: AbortSignal): Promise<SyncResult> {
  if (isStaticMode) {
    return {
      ok: true,
      upToDate: true,
      added: 0,
      removed: 0,
      changedFiles: 0,
      durationMs: 0,
      message: 'Static Vercel build — redeploy to refresh the snapshot.',
      status: await fetchStatus(signal),
    }
  }

  const init: RequestInit = { method: 'POST' }
  if (signal) init.signal = signal
  const response = await fetch('/api/sync', init)
  if (response.status === 502) {
    return readJson<SyncResult>(response)
  }
  if (!response.ok) {
    throw new ApiError('The sync request failed.', response.status)
  }
  return readJson<SyncResult>(response)
}
