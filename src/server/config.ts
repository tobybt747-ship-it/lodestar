import fs from 'node:fs'
import path from 'node:path'

export interface Config {
  port: number
  host: string
  dataDir: string
  dbPath: string
  syncIntervalMinutes: number
  githubToken: string | null
  requestTimeoutMs: number
}

function loadDotEnv(): void {
  const file = path.resolve(process.cwd(), '.env')
  if (!fs.existsSync(file)) return
  const text = fs.readFileSync(file, 'utf8')
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

function intEnv(name: string, fallback: number, min: number): number {
  const raw = process.env[name]
  if (!raw) return fallback
  const value = Number.parseInt(raw, 10)
  if (!Number.isFinite(value) || value < min) return fallback
  return value
}

loadDotEnv()

const dataDir = path.resolve(process.env.DATA_DIR ?? path.join(process.cwd(), 'data'))
const dbPath = path.resolve(process.env.DB_PATH ?? path.join(dataDir, 'fmhy.db'))

export const config: Config = {
  port: intEnv('PORT', 8080, 1),
  host: process.env.HOST ?? '127.0.0.1',
  dataDir,
  dbPath,
  syncIntervalMinutes: intEnv('SYNC_INTERVAL_MINUTES', 30, 1),
  githubToken: process.env.GITHUB_TOKEN?.trim() || null,
  requestTimeoutMs: intEnv('REQUEST_TIMEOUT_MS', 20_000, 1_000),
}

export const SOURCE = {
  repo: 'fmhy/edit',
  branch: 'main',
  docsPath: 'docs',
  rawBase: 'https://raw.githubusercontent.com/fmhy/edit/main/docs',
  site: 'https://fmhy.net',
  repoUrl: 'https://github.com/fmhy/edit',
} as const
