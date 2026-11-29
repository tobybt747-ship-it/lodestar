import Fuse from 'fuse.js'
import type { ApiItem } from '../../shared/types'
import { domainOf } from '../../shared/url'

interface SearchRecord {
  item: ApiItem
  title: string
  desc: string
  domain: string
}

export interface SearchIndex {
  fuse: Fuse<SearchRecord>
  categoryItems: Map<string, number[]>
  itemsById: Map<number, ApiItem>
}

function categoryText(item: ApiItem): string {
  const labels = new Set<string>()
  for (const section of item.sections) {
    for (const label of section) labels.add(label)
  }
  return Array.from(labels).join(' ')
}

export function buildSearchIndex(items: ApiItem[]): SearchIndex {
  const records: SearchRecord[] = []
  const categoryItems = new Map<string, number[]>()
  const itemsById = new Map<number, ApiItem>()

  for (const item of items) {
    itemsById.set(item.id, item)
    records.push({
      item,
      title: item.title,
      desc: item.desc,
      domain: domainOf(item.url),
    })

    const labels = new Set<string>()
    for (const section of item.sections) {
      for (const label of section) labels.add(label.toLowerCase())
    }
    // Also allow searching the joined breadcrumb as a phrase.
    labels.add(categoryText(item).toLowerCase())
    for (const label of labels) {
      const list = categoryItems.get(label) ?? []
      list.push(item.id)
      categoryItems.set(label, list)
    }
  }

  const fuse = new Fuse(records, {
    keys: [
      { name: 'title', weight: 3.2 },
      { name: 'domain', weight: 2.1 },
      { name: 'desc', weight: 1 },
    ],
    threshold: 0.28,
    distance: 120,
    ignoreLocation: true,
    minMatchCharLength: 2,
    includeScore: true,
    shouldSort: true,
  })

  return { fuse, categoryItems, itemsById }
}

export function searchIndex(
  index: SearchIndex,
  query: string,
  allowed: Set<number> | null,
): ApiItem[] {
  const out = new Map<number, ApiItem>()
  for (const result of index.fuse.search(query.trim())) {
    const item = result.item.item
    if (allowed && !allowed.has(item.id)) continue
    out.set(item.id, item)
  }

  // Category labels are matched exactly (as substrings), not through Fuse.
  // Otherwise every item in a category would fuzzily match every query because
  // the category label is present on each record.
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .map((term) => term.trim())
    .filter((term) => term.length >= 2)
  if (terms.length > 0) {
    for (const [label, ids] of index.categoryItems) {
      if (!terms.every((term) => label.includes(term))) continue
      for (const id of ids) {
        if (out.has(id)) continue
        if (allowed && !allowed.has(id)) continue
        const item = index.itemsById.get(id)
        if (item) out.set(id, item)
      }
    }
  }

  return Array.from(out.values())
}

function haystack(item: ApiItem): string {
  const sections = item.sections.map((section) => section.join(' ')).join(' ')
  return `${item.title} ${item.desc} ${domainOf(item.url)} ${sections}`.toLowerCase()
}

/** Fast fallback used while the Fuse index is still being built. */
export function simpleSearch(items: ApiItem[], query: string): ApiItem[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return items
  return items.filter((item) => {
    const text = haystack(item)
    return terms.every((term) => text.includes(term))
  })
}

export function searchTerms(query: string): string[] {
  return Array.from(
    new Set(
      query
        .trim()
        .split(/\s+/)
        .filter((term) => term.length > 0),
    ),
  )
}
