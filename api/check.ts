import type { IncomingMessage, ServerResponse } from 'node:http'
import { checkSite } from '../src/server/health'

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const target = new URL(req.url ?? '/', 'http://localhost').searchParams.get('url')
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  if (!target) {
    res.statusCode = 400
    res.end(JSON.stringify({ error: 'Missing url parameter' }))
    return
  }
  if (target.length > 2_048) {
    res.statusCode = 400
    res.end(JSON.stringify({ error: 'URL is too long' }))
    return
  }
  try {
    res.statusCode = 200
    res.end(JSON.stringify(await checkSite(target)))
  } catch {
    res.statusCode = 500
    res.end(JSON.stringify({ error: 'The reachability check could not run.' }))
  }
}
