import type { IncomingMessage, ServerResponse } from 'node:http'
import { getRequestListener } from '@hono/node-server'
import type { Plugin, ViteDevServer } from 'vite'
import { createApp } from './app.js'
import { initBootstrapCache } from './cache.js'
import { config } from './config.js'
import { openDatabase, type Db } from './db.js'
import { startBackgroundSync } from './runtime.js'

type Next = (error?: unknown) => void
type NodeHandler = (req: IncomingMessage, res: ServerResponse) => void | Promise<void>

/**
 * Mount the same Hono API used in production onto the Vite dev server, so
 * `npm run dev` is a single process on PORT with HMR intact.
 */
export function fmhyApiPlugin(): Plugin {
  let db: Db | null = null
  let stopSync: (() => void) | null = null
  let handler: NodeHandler | null = null

  const setup = async (server: ViteDevServer): Promise<void> => {
    if (db) return
    db = openDatabase(config.dbPath)
    await initBootstrapCache(db, config.dataDir)
    handler = getRequestListener(createApp(db).fetch) as NodeHandler
    server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: Next) => {
      const url = req.url ?? ''
      if (url === '/api' || url.startsWith('/api/')) {
        void handler?.(req, res)
        return
      }
      next()
    })
    stopSync = startBackgroundSync(db)
    server.httpServer?.on('close', () => {
      stopSync?.()
      db?.close()
      db = null
    })
  }

  return {
    name: 'fmhy-local-api',
    async configureServer(server) {
      await setup(server)
    },
    async configurePreviewServer(server) {
      await setup(server as unknown as ViteDevServer)
    },
  }
}
