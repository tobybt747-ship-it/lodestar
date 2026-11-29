import fs from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import Database from 'better-sqlite3'
import { getBootstrap } from './db.js'

/**
 * Short-lived cache renderer. Keeping the 15k-item object graph out of the
 * long-running server process is what keeps RSS comfortably under 150 MB even
 * immediately after a sync.
 */
function main(): void {
  const dbPath = process.argv[2]
  const dataDir = process.argv[3]
  if (!dbPath || !dataDir) {
    console.error('cache-worker: expected <dbPath> <dataDir>')
    process.exit(2)
  }

  const db = new Database(dbPath, { readonly: true, fileMustExist: true })
  try {
    const bootstrap = getBootstrap(db)
    const json = JSON.stringify(bootstrap)
    const gzip = gzipSync(json, { level: 6 })
    const meta = {
      datasetVersion: bootstrap.status.datasetVersion,
      itemCount: bootstrap.items.length,
      generatedAt: bootstrap.generatedAt,
    }

    fs.mkdirSync(dataDir, { recursive: true })
    const target = {
      json: path.join(dataDir, 'bootstrap.json'),
      gzip: path.join(dataDir, 'bootstrap.json.gz'),
      meta: path.join(dataDir, 'bootstrap.meta.json'),
    }
    const tmp = (file: string): string => `${file}.${process.pid}.tmp`
    fs.writeFileSync(tmp(target.json), json, 'utf8')
    fs.writeFileSync(tmp(target.gzip), gzip)
    fs.writeFileSync(tmp(target.meta), JSON.stringify(meta), 'utf8')
    fs.renameSync(tmp(target.json), target.json)
    fs.renameSync(tmp(target.gzip), target.gzip)
    fs.renameSync(tmp(target.meta), target.meta)
  } finally {
    db.close()
  }
}

try {
  main()
} catch (error) {
  console.error('[cache-worker]', error instanceof Error ? error.message : error)
  process.exit(1)
}
