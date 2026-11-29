import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type UIEvent,
} from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { ApiItem, ApiNote, TagDef } from '../../shared/types'
import { pathMatches, type Density, type SortMode } from '../lib/urlState'
import { formatNumber } from '../lib/format'
import { Card } from './Card'
import { EmptyState } from './EmptyState'
import { Icon } from './Icon'
import { NoteCallout } from './NoteCallout'

const CAT_SEP = '\u001f'

export interface ResultsHandle {
  scrollToItem: (id: number) => void
  scrollToTop: () => void
}

interface ResultsProps {
  items: ApiItem[]
  notes: ApiNote[]
  density: Density
  sort: SortMode
  activeCat: string[] | null
  query: string
  terms: string[]
  tagDefs: TagDef[]
  selectedId: number | null
  resetKey: string
  onSelect: (item: ApiItem) => void
  onOpenDetail: (item: ApiItem) => void
  onCopy: (item: ApiItem) => void
  onTag: (tag: string) => void
  onDomain: (domain: string) => void
  onUnsafeView: () => void
  onClearFilters: () => void
  hasFilters: boolean
}

type Row =
  | { kind: 'header'; key: string; path: string[]; count: number; groupPath: string[] }
  | { kind: 'items'; key: string; items: ApiItem[]; groupPath: string[] | null }

interface RowsResult {
  rows: Row[]
  rowIndexByItem: Map<number, number>
}

const GAP: Record<Density, number> = {
  comfortable: 16,
  compact: 12,
  list: 10,
}

const CARD_HEIGHT: Record<Density, number> = {
  comfortable: 200,
  compact: 168,
  list: 106,
}

const MIN_CARD: Record<Density, number> = {
  comfortable: 282,
  compact: 232,
  list: 0,
}

const HEADER_HEIGHT = 56

function displayPath(item: ApiItem, activeCat: string[] | null): string[] {
  if (activeCat && activeCat.length > 0) {
    let best: string[] | null = null
    for (const section of item.sections) {
      if (!pathMatches(section, activeCat)) continue
      if (!best || section.length > best.length) best = section
    }
    if (best) return best
  }
  return item.sections[0] ?? [item.fileLabel]
}

function PathLabel({ path, compact = false }: { path: string[]; compact?: boolean }) {
  if (compact) return <>{path[path.length - 1] ?? ''}</>
  return (
    <>
      {path.map((label, index) => (
        <span
          key={`${label}-${index}`}
          className={index === path.length - 1 ? 'path-last' : 'path-part'}
        >
          {index > 0 ? <span className="path-sep">/</span> : null}
          {label}
        </span>
      ))}
    </>
  )
}

export const Results = forwardRef<ResultsHandle, ResultsProps>(function Results(
  {
    items,
    notes,
    density,
    sort,
    activeCat,
    query,
    terms,
    tagDefs,
    selectedId,
    resetKey,
    onSelect,
    onOpenDetail,
    onCopy,
    onTag,
    onDomain,
    onUnsafeView,
    onClearFilters,
    hasFilters,
  },
  ref,
) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(() =>
    typeof window === 'undefined'
      ? 900
      : Math.max(1, Math.min(4, Math.floor((window.innerWidth - 360) / 300))),
  )
  const [scroll, setScroll] = useState({ visible: false, progress: 0 })
  const frame = useRef(0)

  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) setWidth(entry.contentRect.width)
    })
    observer.observe(element)
    setWidth(element.clientWidth)
    return () => observer.disconnect()
  }, [])

  const gap = GAP[density]
  const cardHeight = CARD_HEIGHT[density]
  const rowHeight = cardHeight + gap
  const columns =
    density === 'list'
      ? 1
      : Math.max(1, Math.min(4, Math.floor((width + gap) / (MIN_CARD[density] + gap))))

  const grouping = sort === 'original' && query.trim().length === 0

  const built = useMemo<RowsResult>(() => {
    const rowIndexByItem = new Map<number, number>()
    const rows: Row[] = []

    if (items.length === 0) return { rows, rowIndexByItem }

    if (!grouping) {
      for (let start = 0; start < items.length; start += columns) {
        const slice = items.slice(start, start + columns)
        const rowIndex = rows.length
        rows.push({
          kind: 'items',
          key: `i:${start}`,
          items: slice,
          groupPath: null,
        })
        for (const item of slice) rowIndexByItem.set(item.id, rowIndex)
      }
      return { rows, rowIndexByItem }
    }

    let cursor = 0
    while (cursor < items.length) {
      const first = items[cursor]
      if (!first) break
      const path = displayPath(first, activeCat)
      const key = path.join(CAT_SEP)
      let end = cursor + 1
      while (end < items.length) {
        const candidate = items[end]
        if (!candidate) break
        if (displayPath(candidate, activeCat).join(CAT_SEP) !== key) break
        end += 1
      }

      rows.push({
        kind: 'header',
        key: `h:${key}:${cursor}`,
        path,
        count: end - cursor,
        groupPath: path,
      })

      for (let start = cursor; start < end; start += columns) {
        const slice = items.slice(start, Math.min(end, start + columns))
        const rowIndex = rows.length
        rows.push({
          kind: 'items',
          key: `i:${start}`,
          items: slice,
          groupPath: path,
        })
        for (const item of slice) rowIndexByItem.set(item.id, rowIndex)
      }
      cursor = end
    }

    return { rows, rowIndexByItem }
  }, [items, grouping, columns, activeCat])

  const virtualizer = useVirtualizer({
    count: built.rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => (built.rows[index]?.kind === 'header' ? HEADER_HEIGHT : rowHeight),
    overscan: 8,
    getItemKey: (index) => built.rows[index]?.key ?? index,
  })

  useEffect(() => {
    virtualizer.measure()
  }, [virtualizer, rowHeight, columns, built.rows.length])

  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    element.scrollTop = 0
    setScroll({ visible: false, progress: 0 })
    virtualizer.scrollToOffset(0)
  }, [resetKey, virtualizer])

  useEffect(() => {
    if (selectedId === null) return
    const rowIndex = built.rowIndexByItem.get(selectedId)
    if (rowIndex !== undefined) virtualizer.scrollToIndex(rowIndex, { align: 'auto' })
  }, [selectedId, built.rowIndexByItem, virtualizer])

  useImperativeHandle(
    ref,
    () => ({
      scrollToItem(id: number) {
        const rowIndex = built.rowIndexByItem.get(id)
        if (rowIndex !== undefined) virtualizer.scrollToIndex(rowIndex, { align: 'auto' })
      },
      scrollToTop() {
        scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
      },
    }),
    [built.rowIndexByItem, virtualizer],
  )

  const onScroll = (event: UIEvent<HTMLDivElement>): void => {
    const element = event.currentTarget
    if (frame.current) return
    frame.current = window.requestAnimationFrame(() => {
      frame.current = 0
      const max = element.scrollHeight - element.clientHeight
      setScroll({
        visible: element.scrollTop > 520,
        progress: max > 0 ? Math.min(1, Math.max(0, element.scrollTop / max)) : 0,
      })
    })
  }

  const virtualItems = virtualizer.getVirtualItems()
  const firstIndex = virtualItems[0]?.index ?? 0
  const currentRow = built.rows[firstIndex]
  const currentPath = currentRow
    ? currentRow.kind === 'header'
      ? currentRow.path
      : currentRow.groupPath
    : activeCat

  const sectionLabel = query.trim()
    ? 'Search results'
    : currentPath && currentPath.length > 0
      ? null
      : sort === 'az'
        ? 'A–Z'
        : sort === 'domain'
          ? 'By domain'
          : 'All links'

  const ring = 2 * Math.PI * 18

  return (
    <div className="results-pane">
      {query.trim() ? null : <NoteCallout notes={notes} activeCat={activeCat} />}

      <div className="section-bar">
        <div className="section-bar-left">
          <span className="eyebrow">Section</span>
          {sectionLabel ? (
            <span className="section-all">{sectionLabel}</span>
          ) : currentPath ? (
            <span className="section-path">
              <PathLabel path={currentPath} />
            </span>
          ) : (
            <span className="section-all">All links</span>
          )}
        </div>
        <div className="section-bar-right">
          <span className="section-count">{formatNumber(items.length)} shown</span>
          <span className="section-sort">
            {sort === 'original' ? 'FMHY order' : sort === 'az' ? 'A–Z' : 'Domain'}
          </span>
        </div>
      </div>

      <div className="results-scroll" ref={scrollRef} onScroll={onScroll}>
        {items.length === 0 ? (
          <EmptyState query={query} hasFilters={hasFilters} onClear={onClearFilters} />
        ) : (
          <div
            className="virtual-canvas"
            style={{ height: `${virtualizer.getTotalSize()}px` }}
          >
            {virtualItems.map((virtualRow) => {
              const row = built.rows[virtualRow.index]
              if (!row) return null
              const style: CSSProperties = {
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${virtualRow.start}px)`,
                height: virtualRow.size,
              }

              if (row.kind === 'header') {
                return (
                  <div className="group-heading" style={style} key={virtualRow.key}>
                    <div className="group-heading-inner">
                      <h2>
                        <PathLabel path={row.path} />
                      </h2>
                      <span>{formatNumber(row.count)}</span>
                    </div>
                  </div>
                )
              }

              return (
                <div className="card-row" style={style} key={virtualRow.key}>
                  <div
                    className={`card-grid card-grid-${density}`}
                    style={{
                      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                      gap: `${gap}px`,
                      height: `${cardHeight}px`,
                    }}
                  >
                    {row.items.map((item) => (
                      <Card
                        key={item.id}
                        item={item}
                        density={density}
                        selected={selectedId === item.id}
                        terms={terms}
                        tagDefs={tagDefs}
                        onSelect={onSelect}
                        onOpenDetail={onOpenDetail}
                        onCopy={onCopy}
                        onTag={onTag}
                        onDomain={onDomain}
                        onUnsafeView={onUnsafeView}
                      />
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <button
        type="button"
        className={`back-to-top${scroll.visible ? ' is-visible' : ''}`}
        onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
        aria-label="Back to top"
        title="Back to top"
        tabIndex={scroll.visible ? 0 : -1}
      >
        <svg viewBox="0 0 44 44" aria-hidden="true">
          <circle cx="22" cy="22" r="18" className="ring-track" />
          <circle
            cx="22"
            cy="22"
            r="18"
            className="ring-progress"
            strokeDasharray={ring}
            strokeDashoffset={ring * (1 - scroll.progress)}
          />
        </svg>
        <Icon name="arrow-up" size={16} />
      </button>
    </div>
  )
})
