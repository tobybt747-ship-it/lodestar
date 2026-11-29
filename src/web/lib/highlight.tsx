import type { ReactNode } from 'react'

interface Range {
  start: number
  end: number
}

/** Highlight all whole-term, case-insensitive matches without regexes. */
export function highlight(text: string, terms: string[]): ReactNode {
  const clean = Array.from(
    new Set(terms.map((term) => term.trim()).filter((term) => term.length > 0)),
  ).sort((a, b) => b.length - a.length)
  if (clean.length === 0 || !text) return text

  const lower = text.toLowerCase()
  const ranges: Range[] = []
  for (const term of clean) {
    const needle = term.toLowerCase()
    let from = 0
    while (ranges.length < 80) {
      const index = lower.indexOf(needle, from)
      if (index === -1) break
      ranges.push({ start: index, end: index + needle.length })
      from = index + Math.max(1, needle.length)
    }
  }
  if (ranges.length === 0) return text

  ranges.sort((a, b) => a.start - b.start)
  const merged: Range[] = []
  for (const range of ranges) {
    const last = merged[merged.length - 1]
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end)
    else merged.push({ ...range })
  }

  const parts: ReactNode[] = []
  let cursor = 0
  for (const [index, range] of merged.entries()) {
    if (range.start > cursor) parts.push(text.slice(cursor, range.start))
    parts.push(
      <mark key={`mark-${index}`} className="hl">
        {text.slice(range.start, range.end)}
      </mark>,
    )
    cursor = range.end
  }
  if (cursor < text.length) parts.push(text.slice(cursor))
  return parts
}
