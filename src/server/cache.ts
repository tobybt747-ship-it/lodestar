import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { getStatus, hasData, type Db } from './db.js'

interface CacheMeta {
  datasetVersion: string | null
  itemCount: number
  generatedAt: string
}

interface CacheState {
  json: string
  gzip: Buffer
  meta: CacheMeta
}

interface RenderedBootstrap {
  json: string
  gzip: Buffer
  generatedAt: string
}

let current: CacheState | null = null
let cacheDir: string | null = null

function paths(dir: string): { json: string; gzip: string; meta: string } {
  return {
    json: path.join(dir, 'bootstrap.json'),
    gzip: path.join(dir, 'bootstrap.json.gz'),
    meta: path.join(dir, 'bootstrap.meta.json'),
  }
}

function readJsonFile<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T
  } catch {
    return null
  }
}

function validFor(db: Db, meta: CacheMeta): boolean {
  const status = getStatus(db)
  return (
    hasData(db) &&
    meta.datasetVersion !== null &&
    meta.datasetVersion === status.datasetVersion &&
    meta.itemCount === status.itemCount
  )
}

function loadFromDisk(dir: string): CacheState | null {
  const target = paths(dir)
  const meta = readJsonFile<CacheMeta>(target.meta)
  if (!meta) return null
  try {
    return {
      json: fs.readFileSync(target.json, 'utf8'),
      gzip: fs.readFileSync(target.gzip),
      meta,
    }
  } catch {
    return null
  }
}

function workerInvocation(): { script: string; args: string[] } {
  const bundled = process.argv[1]?.includes('dist-server') ?? false
  const bundledScript = path.resolve(process.cwd(), 'dist-server/cache-worker.js')
  const sourceScript = path.resolve(process.cwd(), 'src/server/cache-worker.ts')
  if (bundled && fs.existsSync(bundledScript)) {
    return { script: bundledScript, args: [] }
  }
  return { script: sourceScript, args: ['--import', 'tsx'] }
}

async function runWorker(dbPath: string, dataDir: string): Promise<void> {
  const { script, args } = workerInvocation()
  if (!fs.existsSync(script)) {
    throw new Error(`Cache worker script is missing at ${script}`)
  }

  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, [...args, script, dbPath, dataDir], {
      cwd: process.cwd(),
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stderr = ''
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill('SIGKILL')
      reject(new Error('Cache worker timed out'))
    }, 60_000)
    timer.unref()

    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.on('error', (error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(error)
    })
    child.on('exit', (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (code === 0) resolve()
      else reject(new Error(stderr.trim() || `Cache worker exited with code ${String(code)}`))
    })
  })
}

/**
 * Re-render the browser payload out-of-process. The server keeps only the two
 * serialized buffers, never the full item object graph.
 */
export async function refreshBootstrapCache(
  db: Db,
  dataDir?: string,
): Promise<RenderedBootstrap | null> {
  const dir = dataDir ?? cacheDir
  if (!dir) throw new Error('Bootstrap cache directory was not initialised')
  cacheDir = dir
  if (!hasData(db)) {
    current = null
    return null
  }

  await runWorker(db.name, dir)
  const loaded = loadFromDisk(dir)
  if (!loaded) throw new Error('Cache worker finished but produced no readable cache')
  current = loaded
  return { json: loaded.json, gzip: loaded.gzip, generatedAt: loaded.meta.generatedAt }
}

/** Load a cache that still matches the current dataset, otherwise rebuild it. */
export async function initBootstrapCache(db: Db, dataDir: string): Promise<void> {
  cacheDir = dataDir
  const existing = loadFromDisk(dataDir)
  if (existing && validFor(db, existing.meta)) {
    current = existing
    return
  }

  if (hasData(db)) {
    try {
      await refreshBootstrapCache(db, dataDir)
    } catch (error) {
      console.error('[cache] could not build bootstrap cache:', error)
    }
  }
}

export async function bootstrapPayload(db: Db): Promise<RenderedBootstrap> {
  const status = getStatus(db)
  if (
    current &&
    current.meta.datasetVersion === status.datasetVersion &&
    current.meta.itemCount === status.itemCount
  ) {
    return { json: current.json, gzip: current.gzip, generatedAt: current.meta.generatedAt }
  }

  if (!cacheDir) cacheDir = path.resolve(process.cwd(), 'data')
  const rendered = await refreshBootstrapCache(db, cacheDir)
  if (!rendered) throw new Error('No dataset available')
  return rendered
}

export type { RenderedBootstrap }
