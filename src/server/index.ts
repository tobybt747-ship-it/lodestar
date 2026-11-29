import { serve } from '@hono/node-server'
import { createApp } from './app.js'
import { initBootstrapCache } from './cache.js'
import { config, SOURCE } from './config.js'
import { openDatabase } from './db.js'
import { startBackgroundSync } from './runtime.js'

const db = openDatabase(config.dbPath)
await initBootstrapCache(db, config.dataDir)
const app = createApp(db, { staticDir: './dist' })

const server = serve(
  {
    fetch: app.fetch,
    port: config.port,
    hostname: config.host,
  },
  (info) => {
    console.log('')
    console.log(`  Lodestar     http://localhost:${info.port}`)
    console.log(`  data         ${config.dbPath}`)
    console.log(`  source       ${SOURCE.repo} (${SOURCE.branch}/${SOURCE.docsPath})`)
    console.log(`  attribution  ${SOURCE.site}`)
    console.log('')
  },
)

const stopSync = startBackgroundSync(db)

let shuttingDown = false
function shutdown(signal: string): void {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`\n[server] ${signal}; shutting down`)
  stopSync()
  server.close(() => {
    db.close()
    process.exit(0)
  })
  setTimeout(() => {
    db.close()
    process.exit(0)
  }, 3_000).unref()
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
