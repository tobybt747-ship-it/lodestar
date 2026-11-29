import fs from 'node:fs'
import path from 'node:path'
import type { Bootstrap, UnsafePayload } from '../src/shared/types.js'
import { config } from '../src/server/config.js'
import { getBootstrap, getStatus, getUnsafe, hasData, openDatabase } from '../src/server/db.js'
import { runSync } from '../src/server/sync.js'

/**
 * Vercel has no persistent writable filesystem or background process. This
 * build step syncs once, then emits the exact payloads the client needs as
 * static JSON under public/data. The UI runs in VITE_STATIC_DATA mode and the
 * only serverless function is /api/check.
 */
async function main(): Promise<void> {
  const db = openDatabase(config.dbPath)
  try {
    if (!hasData(db) || process.env['VERCEL'] === '1') {
      console.log('[vercel] syncing FMHY docs into the build')
      const result = await runSync(db, { force: true })
      if (!result.ok) {
        if (!hasData(db)) throw new Error(result.message)
        console.warn(`[vercel] sync failed; using cached snapshot: ${result.message}`)
      } else {
        console.log(`[vercel] ${result.message} in ${result.durationMs} ms`)
      }
    }

    const bootstrap: Bootstrap = getBootstrap(db)
    const statusValue = getStatus(db)
    const unsafe: UnsafePayload = { sites: getUnsafe(db), status: statusValue }
    const outDir = path.resolve(process.cwd(), 'public/data')
    fs.mkdirSync(outDir, { recursive: true })
    fs.writeFileSync(path.join(outDir, 'bootstrap.json'), JSON.stringify(bootstrap))
    fs.writeFileSync(path.join(outDir, 'unsafe.json'), JSON.stringify(unsafe))
    fs.writeFileSync(path.join(outDir, 'status.json'), JSON.stringify(statusValue))
    console.log(
      `[vercel] wrote ${bootstrap.items.length.toLocaleString()} links, ` +
        `${unsafe.sites.length.toLocaleString()} unsafe rows, ${bootstrap.categories.length} categories`,
    )
  } finally {
    db.close()
  }
}

main().catch((error: unknown) => {
  console.error('[vercel] build data generation failed:', error)
  process.exit(1)
})
