import { describe, expect, it } from 'vitest'
import { hostMatchesToken, tldOf } from '../src/shared/url'
import type { MergedItem } from '../src/server/model'
import { deriveTags } from '../src/server/tags'

function item(overrides: Partial<MergedItem> = {}): MergedItem {
  return {
    url: 'https://example.com',
    urlKey: 'https://example.com',
    title: 'Example',
    description: '',
    file: 'misc',
    fileLabel: 'Miscellaneous',
    flags: [],
    aliases: [],
    links: [],
    orderIndex: 1,
    memberships: [
      {
        file: 'misc',
        fileLabel: 'Miscellaneous',
        sectionPath: ['Miscellaneous', 'Tools'],
        orderIndex: 1,
      },
    ],
    tags: [],
    ...overrides,
  }
}

function ids(entry: MergedItem): string[] {
  return deriveTags(entry).map((tag) => tag.id)
}

describe('derived tags', () => {
  it('detects open source, self-hosted and account requirements', () => {
    const tags = ids(
      item({
        url: 'https://github.com/example/app',
        description: 'Self-hosted with Docker. Requires an account.',
      }),
    )
    expect(tags).toContain('open-source')
    expect(tags).toContain('self-hosted')
    expect(tags).toContain('requires-account')
  })

  it('detects paywalls, extensions, Android and subreddits', () => {
    expect(ids(item({ description: 'Premium subscription required' }))).toContain('paid')
    expect(
      ids(item({ url: 'https://chrome.google.com/webstore/detail/example' })),
    ).toContain('extension')
    expect(ids(item({ description: 'Android APK download' }))).toContain('android')
    expect(ids(item({ url: 'https://www.reddit.com/r/example/' }))).toContain('subreddit')
  })

  it('separates tool-like entries from content sites', () => {
    expect(ids(item({ title: 'Download Manager', description: 'A download manager tool' }))).toContain(
      'tool',
    )
    expect(
      ids(
        item({
          file: 'video',
          title: 'Streaming Site',
          description: 'Watch movies',
          memberships: [
            {
              file: 'video',
              fileLabel: 'Movies / TV / Anime',
              sectionPath: ['Movies / TV / Anime', 'Streaming Sites'],
              orderIndex: 1,
            },
          ],
        }),
      ),
    ).toContain('content')
  })
})

describe('unsafe host matching', () => {
  it('matches exact labels without substring false positives', () => {
    expect(hostMatchesToken('steamunlocked.net', 'steamunlocked')).toBe(true)
    expect(hostMatchesToken('www.oceanofgames.com', 'oceanofgames')).toBe(true)
    expect(hostMatchesToken('download.com', 'downloadcom')).toBe(true)
    expect(hostMatchesToken('qbittorrent.org', 'bittorrent')).toBe(false)
    expect(hostMatchesToken('protectedtext.com', 'protected')).toBe(false)
    expect(hostMatchesToken('notsteamunlocked.com', 'steamunlocked')).toBe(false)
  })
})

describe('TLD helper', () => {
  it('handles simple and compound TLDs', () => {
    expect(tldOf('example.com')).toBe('com')
    expect(tldOf('sub.example.co.uk')).toBe('co.uk')
    expect(tldOf('example.io')).toBe('io')
    expect(tldOf('localhost')).toBe('')
  })
})
