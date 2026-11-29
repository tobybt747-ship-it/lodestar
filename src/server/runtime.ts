import type { Db } from './db.js'
import { refreshBootstrapCache } from './cache.js'
import { config } from './config.js'
import { getStatus, hasData } from './db.js'
import { runSync, shouldSyncOnStart, startScheduler } from './sync.js'

/**
 * Kick an initial sync when needed and keep the periodic loop running. The
 * server listens immediately; the UI polls until the first snapshot lands.
 */
export function startBackgroundSync(db: Db): () => void {
  const stopScheduler = startScheduler(db)
  let stopped = false
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let retryAttempt = 0

  const run = async (reason: string): Promise<void> => {
    const before = getStatus(db).datasetVersion
    console.log(`[sync] starting ${reason} (interval ${config.syncIntervalMinutes} min)`)
    const result = await runSync(db)
    if (stopped) return
    if (result.ok) {
      retryAttempt = 0
      try {
        if (result.status.datasetVersion !== before) await refreshBootstrapCache(db)
      } catch (error) {
        console.error('[cache] post-sync cache refresh failed:', error)
      }
      const status = getStatus(db)
      console.log(
        `[sync] ${result.message} — ${status.itemCount.toLocaleString()} links in ${result.durationMs} ms`,
      )
      return
    }

    console.warn(`[sync] ${reason} failed: ${result.message}`)
    // A machine may boot before the network is ready. Retry the first sync
    // with backoff instead of waiting a full sync interval for an empty index.
    if (!hasData(db)) {
      retryAttempt += 1
      const delay = Math.min(60_000 * 2 ** (retryAttempt - 1), 300_000)
      console.log(`[sync] retrying first sync in ${Math.round(delay / 1000)}s`)
      retryTimer = setTimeout(() => {
        retryTimer = null
        void run('first-run retry')
      }, delay)
    }
  }

  if (shouldSyncOnStart(db)) {
    void run(hasData(db) ? 'scheduled refresh' : 'first run')
  } else {
    const status = getStatus(db)
    console.log(
      `[sync] serving ${status.itemCount.toLocaleString()} cached links; next check in ≤ ${config.syncIntervalMinutes} min`,
    )
  }

  return () => {
    stopped = true
    stopScheduler()
    if (retryTimer) clearTimeout(retryTimer)
  }
}
