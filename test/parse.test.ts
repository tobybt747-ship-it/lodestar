import { describe, expect, it } from 'vitest'
import { canonicalUrl, dedupeKey, resolveHref } from '../src/shared/url'
import { parseDocument } from '../src/server/parse'
import { mergeItems } from '../src/server/sync'
import type { Membership } from '../src/server/model'

const FILE = 'video'
const LABEL = 'Movies / TV / Anime'

function parse(text: string, options: Partial<Parameters<typeof parseDocument>[0]> = {}) {
  return parseDocument({ file: FILE, fileLabel: LABEL, text, ...options })
}

function membership(sectionPath: string[], orderIndex = 1): Membership {
  return { file: FILE, fileLabel: LABEL, sectionPath, orderIndex }
}

describe('markdown parser', () => {
  it('builds the full heading hierarchy and strips leading flags', () => {
    const doc = parse(`# ► Streaming Sites

## ▷ Stream Aggregators

* 🌐 **[Catflix](https://www.catflix.mov/?utm_source=test)** - 4K / External Subs / [Discord](https://discord.gg/x)
* ⭐ **[PopcornMovies](https://popcornmovies.st/)** or [BingeBox](https://bingebox.ac/) - 4K / [Status](https://status.example)
* 🌟 [⁠Cinejoy](https://cinejoy.pk/) - 4K / [Discord](https://discord.gg/x)
`)
    expect(doc.items).toHaveLength(3)

    const [catflix, popcorn, cinejoy] = doc.items
    expect(catflix?.title).toBe('Catflix')
    expect(catflix?.url).toBe('https://catflix.mov')
    expect(catflix?.sectionPath).toEqual([LABEL, 'Streaming Sites', 'Stream Aggregators'])
    expect(catflix?.flags).toEqual(['web'])
    expect(catflix?.description).toBe('4K / External Subs')
    expect(catflix?.aliases).toEqual([])
    expect(catflix?.links).toEqual([{ title: 'Discord', url: 'https://discord.gg/x' }])

    expect(popcorn?.flags).toEqual(['starred'])
    expect(popcorn?.aliases).toEqual([{ title: 'BingeBox', url: 'https://bingebox.ac' }])
    expect(popcorn?.description).toBe('4K')

    expect(cinejoy?.title).toBe('Cinejoy')
    expect(cinejoy?.flags).toEqual(['featured'])
  })

  it('keeps notes at section level and never as links', () => {
    const doc = parse(`# ► Streaming Sites

* **Note** - Check streams yourself and install an [adblocker](https://ublockorigin.com/).
* [Catflix](https://catflix.mov/) - 4K
`)
    expect(doc.items).toHaveLength(1)
    expect(doc.notes).toHaveLength(1)
    expect(doc.notes[0]?.sectionPath).toEqual([LABEL, 'Streaming Sites'])
    expect(doc.notes[0]?.text).toContain('Check streams yourself')
    expect(doc.notes[0]?.text).toContain('adblocker')
    expect(doc.notes[0]?.text.startsWith('Note')).toBe(false)
  })

  it('separates mirrors from inline description links', () => {
    const doc = parse(`# ► Apps

* [Qux](https://qux.example/) Use with [VPN](https://vpn.example) and the [manual](https://manual.example)
* [A](https://a.example) or [B](https://b.example) - A mirror pair / [GitHub](https://github.com/a)
`)
    const [qux, pair] = doc.items
    expect(qux?.description).toBe('Use with VPN and the manual')
    expect(qux?.aliases).toEqual([])
    expect(qux?.links.map((link) => link.title)).toEqual(['VPN', 'manual'])

    expect(pair?.aliases).toEqual([{ title: 'B', url: 'https://b.example' }])
    expect(pair?.description).toBe('A mirror pair')
    expect(pair?.links).toEqual([{ title: 'GitHub', url: 'https://github.com/a' }])
  })

  it('parses bare URLs and skips anchors, images, relative links and code fences', () => {
    const doc = parse(`# ► Tools

\`\`\`md
* [Inside code](https://inside.example)
\`\`\`

| Name | Link |
| --- | --- |
| Table | [Table](https://table.example) |

* [Anchor](#anchor)
* [Relative](../other.md)
* ![image](https://images.example/x.png)
* [Broken](https://broken.example
* https://bare.example/path/
`)
    expect(doc.items).toHaveLength(1)
    expect(doc.items[0]?.title).toBe('bare.example')
    expect(doc.items[0]?.url).toBe('https://bare.example/path')
    expect(doc.warnings.length).toBeGreaterThan(0)
  })

  it('does not crash on malformed headings or empty bullets', () => {
    const doc = parse(`###
*
* 
* [](https://empty.example)
* [Valid](https://valid.example) - Description
`)
    expect(doc.items).toHaveLength(1)
    expect(doc.items[0]?.title).toBe('Valid')
    expect(doc.items[0]?.sectionPath).toEqual([LABEL])
  })

  it('keeps legitimate numeric site titles', () => {
    const doc = parse(`# ► Reading

* [84000](https://84000.co/) - Buddhism
* [99](https://www.99.media/pt/) - Documentaries
`)
    expect(doc.items.map((item) => item.title)).toEqual(['84000', '99'])
    expect(doc.items[1]?.url).toBe('https://99.media/pt')
  })

  it('deduplicates identical URLs inside one bullet', () => {
    const doc = parse(`* [A](https://a.example/), [A2](https://www.a.example) - Description
`)
    expect(doc.items).toHaveLength(1)
    expect(doc.items[0]?.aliases).toEqual([])
    expect(doc.items[0]?.description).toBe('Description')
  })
})

describe('unsafe.md handling', () => {
  it('imports bare names, aliases and informational reference links', () => {
    const doc = parseDocument({
      file: 'unsafe',
      fileLabel: 'Unsafe / Avoid',
      allowBareTitles: true,
      text: `### Game Sites

* **Note** - Scene groups do not have their own sites.
* 🌐 **[Untrusted Sites](https://rentry.org/pgames#untrusted-sites)** / **[Uploaders](https://rentry.org/pgames#uploaders)** - More Complete Lists
* OceanOfGames - Caught with malware multiple times
* IGG Games / Load Games - Highly distrusted for [doxxing](https://i.ibb.co/x.png)
`,
    })
    expect(doc.items).toHaveLength(0)
    expect(doc.notes).toHaveLength(1)
    expect(doc.unsafe).toHaveLength(3)

    const informational = doc.unsafe[0]
    expect(informational?.name).toBe('Untrusted Sites')
    expect(informational?.url).toBe('https://rentry.org/pgames#untrusted-sites')
    expect(informational?.danger).toBe(false)
    expect(informational?.informational).toBe(true)

    const ocean = doc.unsafe[1]
    expect(ocean?.name).toBe('OceanOfGames')
    expect(ocean?.url).toBeNull()
    expect(ocean?.danger).toBe(true)
    expect(ocean?.aliases).toContain('OceanOfGames')

    const igg = doc.unsafe[2]
    expect(igg?.aliases).toEqual(['IGG Games / Load Games', 'IGG Games', 'Load Games'])
    expect(igg?.description).toBe('Highly distrusted for doxxing')
    expect(igg?.sectionPath).toEqual(['Unsafe / Avoid', 'Game Sites'])
  })
})

describe('cross-file dedupe', () => {
  it('keeps one URL and all memberships, preferring the descriptive title', () => {
    const first = parse(`# ► Streaming

* [Cinejoy](https://cinejoy.pk/) - Movies
`)
    const second = parseDocument({
      file: 'misc',
      fileLabel: 'Miscellaneous',
      text: `# ► Fun

* [Cinejoy Movies](https://www.cinejoy.pk) - Movies and TV
`,
    })

    expect(first.items[0] && second.items[0]).toBeTruthy()
    const one = first.items[0]
    const two = second.items[0]
    if (!one || !two) throw new Error('fixtures failed to parse')

    const merged = mergeItems([
      { item: one, membership: membership(one.sectionPath, 10) },
      { item: two, membership: { ...membership(two.sectionPath, 20), file: 'misc', fileLabel: 'Miscellaneous' } },
    ])

    expect(merged).toHaveLength(1)
    expect(merged[0]?.urlKey).toBe(dedupeKey('https://cinejoy.pk'))
    expect(merged[0]?.title).toBe('Cinejoy Movies')
    expect(merged[0]?.memberships).toHaveLength(2)
    expect(merged[0]?.description).toBe('Movies and TV')
  })
})

describe('url helpers', () => {
  it('canonicalises hosts, trailing slashes and tracking parameters', () => {
    expect(canonicalUrl('https://WWW.Example.com/path/?utm_source=x&b=2&a=1#frag')).toBe(
      'https://example.com/path?a=1&b=2#frag',
    )
    expect(dedupeKey('https://example.com/path/')).toBe(dedupeKey('https://www.example.com/path'))
    expect(dedupeKey('https://example.com/?fbclid=123')).toBe('https://example.com')
  })

  it('resolves relative links only when explicitly allowed', () => {
    expect(resolveHref('/privacy')).toBeNull()
    expect(resolveHref('/privacy', { base: 'https://fmhy.net/', allowInternal: true })).toBe(
      'https://fmhy.net/privacy',
    )
    expect(resolveHref('mailto:test@example.com')).toBeNull()
    expect(resolveHref('#anchor')).toBeNull()
  })
})
