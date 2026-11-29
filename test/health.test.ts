import { describe, expect, it } from 'vitest'
import { classifyStatus, isPrivateHostname } from '../src/server/health'

describe('site health classification', () => {
  it('marks 2xx and 3xx as reachable', () => {
    expect(classifyStatus(200).status).toBe('up')
    expect(classifyStatus(204).status).toBe('up')
    expect(classifyStatus(301).status).toBe('up')
  })

  it('marks 404, 410 and 5xx as down', () => {
    expect(classifyStatus(404).status).toBe('down')
    expect(classifyStatus(410).status).toBe('down')
    expect(classifyStatus(500).status).toBe('down')
    expect(classifyStatus(503).status).toBe('down')
  })

  it('marks restricted or rate-limited responses as unsure', () => {
    expect(classifyStatus(401).status).toBe('unknown')
    expect(classifyStatus(403).status).toBe('unknown')
    expect(classifyStatus(429).status).toBe('unknown')
    expect(classifyStatus(451).status).toBe('unknown')
  })

  it('does not block ordinary hostnames that start with fc or fd', () => {
    expect(isPrivateHostname('fc2.com')).toBe(false)
    expect(isPrivateHostname('fdomain.com')).toBe(false)
    expect(isPrivateHostname('example.com')).toBe(false)
  })

  it('blocks localhost and private network literals', () => {
    expect(isPrivateHostname('localhost')).toBe(true)
    expect(isPrivateHostname('127.0.0.1')).toBe(true)
    expect(isPrivateHostname('10.2.3.4')).toBe(true)
    expect(isPrivateHostname('172.20.1.1')).toBe(true)
    expect(isPrivateHostname('192.168.1.4')).toBe(true)
    expect(isPrivateHostname('169.254.1.1')).toBe(true)
    expect(isPrivateHostname('::1')).toBe(true)
    expect(isPrivateHostname('fc00::1')).toBe(true)
    expect(isPrivateHostname('fe80::1')).toBe(true)
  })
})
