import { refreshBootstrapCache } from './cache.js'
import fs from 'node:fs'
import { config } from './config.js'
import { dbSizeBytes, getBootstrap, getFileSources, getStatus, openDatabase, wipe } from './db.js'
import { parseDocument } from './parse.js'
import { FILE_BY_NAME, labelForFile, UNSAFE_LABEL } from './files.js'
import { runSync } from './sync.js'
import { domainOf } from '../shared/url.js'

function formatBytes(value: number): string {
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

function dump(): void {
  const db = openDatabase(config.dbPath)
  const status = getStatus(db)
  const files = getFileSources(db)
  const bootstrap = getBootstrap(db)
  const size = dbSizeBytes(config.dbPath)

  console.log('')
  console.log('Lodestar — index dump')
  console.log('─'.repeat(72))
  console.log(`database      ${config.dbPath}`)
  console.log(`database size ${formatBytes(size)}`)
  console.log(`unique links  ${status.itemCount.toLocaleString()}`)
  console.log(`unsafe rows   ${status.unsafeCount.toLocaleString()}`)
  console.log(`files cached  ${status.fileCount.toLocaleString()}`)
  console.log(`categories    ${bootstrap.categories.length.toLocaleString()} roots`)
  console.log(`notes         ${bootstrap.notes.length.toLocaleString()}`)
  console.log(`last sync     ${status.lastSyncAt ?? 'never'}`)
  console.log(`sync state    ${status.status}${status.message ? ` — ${status.message}` : ''}`)
  console.log(`memory (rss)  ${formatBytes(process.memoryUsage().rss)}`)
  console.log('')

  console.log('Per-file parse (primary entries, before cross-file dedupe)')
  console.log('─'.repeat(72))
  console.log(
    ['file', 'bullets', 'items', 'notes', 'unsafe']
      .map((value, index) => (index === 0 ? value.padEnd(26) : value.padStart(9)))
      .join(''),
  )

  let totalBullets = 0
  let totalItems = 0
  let totalNotes = 0
  let totalUnsafe = 0

  for (const [name, file] of Array.from(files).sort((a, b) => {
    const orderA = FILE_BY_NAME.get(a[0])?.order ?? 9000
    const orderB = FILE_BY_NAME.get(b[0])?.order ?? 9000
    return orderA - orderB
  })) {
    const bulletCount = file.content
      .split(/\r?\n/)
      .filter((line) => /^\s*[*+-]\s+/.test(line)).length
    const label = FILE_BY_NAME.get(name)?.label ?? labelForFile(name)
    const doc = parseDocument({
      file: name,
      fileLabel: name === 'unsafe' ? UNSAFE_LABEL : label,
      text: file.content,
      allowBareTitles: name === 'unsafe',
    })
    totalBullets += bulletCount
    totalItems += doc.items.length
    totalNotes += doc.notes.length
    totalUnsafe += doc.unsafe.length
    console.log(
      name.padEnd(26) +
        String(bulletCount).padStart(9) +
        String(doc.items.length).padStart(9) +
        String(doc.notes.length).padStart(9) +
        String(doc.unsafe.length).padStart(9),
    )
  }

  console.log('─'.repeat(72))
  console.log(
    'TOTAL'.padEnd(26) +
      String(totalBullets).padStart(9) +
      String(totalItems).padStart(9) +
      String(totalNotes).padStart(9) +
      String(totalUnsafe).padStart(9),
  )
  console.log('')
  console.log('Sample records')
  console.log('─'.repeat(72))
  const sample = bootstrap.items
    .filter((item) => item.sections.length > 0)
    .filter((_, index) => index % Math.max(1, Math.floor(bootstrap.items.length / 8)) === 0)
    .slice(0, 8)
  for (const item of sample) {
    const tags = item.tags
      .filter((tag) => tag.confidence >= 0.55)
      .map((tag) => tag.id)
      .join(', ')
    console.log(`• ${item.title}  [${domainOf(item.url)}]`)
    console.log(`  ${item.sections[0]?.join(' › ') ?? item.fileLabel}`)
    console.log(`  ${item.url}`)
    if (item.desc) console.log(`  ${item.desc.slice(0, 140)}`)
    if (tags) console.log(`  tags: ${tags}`)
  }
  console.log('')
  if (bootstrap.unsafeTokenCount > 0) {
    console.log(`Unsafe host tokens: ${bootstrap.unsafeTokenCount}`)
  }
  db.close()
}

async function main(): Promise<void> {
  const command = process.argv[2] ?? 'dump'
  if (command === 'dump') {
    dump()
    return
  }
  if (command === 'sync') {
    const db = openDatabase(config.dbPath)
    const result = await runSync(db, { force: true })
    if (result.ok) await refreshBootstrapCache(db, config.dataDir)
    console.log(JSON.stringify(result, null, 2))
    db.close()
    process.exitCode = result.ok ? 0 : 1
    return
  }
  if (command === 'wipe') {
    const db = openDatabase(config.dbPath)
    wipe(db)
    for (const file of ['bootstrap.json', 'bootstrap.json.gz', 'bootstrap.meta.json']) {
      try {
        fs.rmSync(`${config.dataDir}/${file}`, { force: true })
      } catch {
        // The cache is optional.
      }
    }
    console.log(`Wiped ${config.dbPath}. Run "npm run dev" or "npm run sync" to fetch again.`)
    db.close()
    return
  }
  console.error(`Unknown command "${command}". Use dump, sync or wipe.`)
  process.exitCode = 2
}

await main()
