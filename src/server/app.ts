import { Hono } from 'hono'
import { serveStatic } from '@hono/node-server/serve-static'
import type { ApiUnsafeSite, Bootstrap, SyncResult, SyncStatus } from '../shared/types.js'
import { bootstrapPayload, refreshBootstrapCache } from './cache.js'
import { getStatus, getUnsafe, hasData, type Db } from './db.js'
import { checkSite } from './health.js'
import { runSync } from './sync.js'

interface ApiError {
  error: string
  status: SyncStatus
}

function isApiError(value: Bootstrap | ApiError): value is ApiError {
  return 'error' in value
}

export interface AppOptions {
  staticDir?: string
}

export function createApp(db: Db, options: AppOptions = {}): Hono {
  const app = new Hono()

  app.use('/api/*', async (c, next) => {
    await next()
    c.header('cache-control', 'no-store')
    c.header('x-content-type-options', 'nosniff')
  })

  app.get('/api/health', (c) =>
    c.json({
      ok: true,
      status: getStatus(db),
      pid: process.pid,
      now: new Date().toISOString(),
    }),
  )

  app.get('/api/status', (c) => c.json(getStatus(db)))

  app.get('/api/bootstrap', async (c) => {
    const status = getStatus(db)
    if (!hasData(db)) {
      const error: ApiError = {
        error:
          status.status === 'error'
            ? 'The first sync failed. The server is retrying on its normal schedule.'
            : 'The first sync is still running.',
        status,
      }
      return c.json(error, 503)
    }
    const payload = await bootstrapPayload(db)
    const headers = {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      vary: 'Accept-Encoding',
    }
    const acceptsGzip = (c.req.header('accept-encoding') ?? '').includes('gzip')
    if (acceptsGzip) {
      const buffer = payload.gzip
      const body = buffer.buffer.slice(
        buffer.byteOffset,
        buffer.byteOffset + buffer.byteLength,
      ) as ArrayBuffer
      return c.body(body, 200, { ...headers, 'content-encoding': 'gzip' })
    }
    return c.body(payload.json, 200, headers)
  })

  app.get('/api/unsafe', (c) => {
    const payload: { sites: ApiUnsafeSite[]; status: SyncStatus } = {
      sites: getUnsafe(db),
      status: getStatus(db),
    }
    return c.json(payload)
  })

  app.get('/api/check', async (c) => {
    const target = c.req.query('url')
    if (!target) return c.json({ error: 'Missing url parameter' }, 400)
    if (target.length > 2_048) return c.json({ error: 'URL is too long' }, 400)
    return c.json(await checkSite(target))
  })

  app.post('/api/sync', async (c) => {
    const before = getStatus(db).datasetVersion
    const result: SyncResult = await runSync(db, { force: true })
    if (result.ok && result.status.datasetVersion !== before) {
      try {
        await refreshBootstrapCache(db)
      } catch (error) {
        console.error('[cache] could not refresh bootstrap cache:', error)
      }
    }
    return c.json(result, result.ok ? 200 : 502)
  })

  if (options.staticDir) {
    const root = options.staticDir
    app.use('/assets/*', async (c, next) => {
      await next()
      c.header('cache-control', 'public, max-age=31536000, immutable')
    })
    app.use('/fonts/*', async (c, next) => {
      await next()
      c.header('cache-control', 'public, max-age=31536000, immutable')
    })
    app.use('*', async (c, next) => {
      await next()
      c.header('x-content-type-options', 'nosniff')
      c.header('referrer-policy', 'strict-origin-when-cross-origin')
      c.header('x-frame-options', 'DENY')
      c.header(
        'content-security-policy',
        [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: https:",
          "font-src 'self'",
          "connect-src 'self'",
          "base-uri 'self'",
          "form-action 'self'",
          "frame-ancestors 'none'",
        ].join('; '),
      )
    })
    app.use('*', serveStatic({ root }))
    app.get('*', serveStatic({ path: `${root}/index.html` }))
  }

  app.notFound((c) => c.json({ error: 'Not found' }, 404))
  app.onError((error, c) => {
    console.error('[http] unhandled error:', error)
    return c.json({ error: 'Internal server error' }, 500)
  })

  return app
}

export { isApiError }
