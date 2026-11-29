import { useEffect, useRef, useState, type RefObject } from 'react'
import type { TagDef } from '../../shared/types'
import type { Density, SortMode } from '../lib/urlState'
import { formatNumber } from '../lib/format'
import { Icon } from './Icon'

interface ToolbarProps {
  queryInput: string
  searchRef: RefObject<HTMLInputElement | null>
  total: number
  resultCount: number
  searchPending: boolean
  onQueryChange: (value: string) => void
  onSubmitQuery: () => void
  onClearQuery: () => void
  sort: SortMode
  onSort: (value: SortMode) => void
  density: Density
  onDensity: (value: Density) => void
  activeCat: string[] | null
  onClearCat: () => void
  tags: string[]
  tagDefs: TagDef[]
  tagCounts: Map<string, number>
  onToggleTag: (id: string) => void
  domains: string[]
  domainCounts: Array<[string, number]>
  onToggleDomain: (domain: string) => void
  tlds: string[]
  tldCounts: Array<[string, number]>
  onToggleTld: (tld: string) => void
  onClearFilters: () => void
  hasFilters: boolean
  unsafeView: boolean
}

const SORT_LABELS: Record<SortMode, string> = {
  original: 'FMHY order',
  az: 'A–Z',
  domain: 'Domain',
}

const DENSITIES: Array<{ id: Density; label: string; icon: 'grid' | 'compact' | 'list' }> = [
  { id: 'comfortable', label: 'Comfortable', icon: 'grid' },
  { id: 'compact', label: 'Compact', icon: 'compact' },
  { id: 'list', label: 'List', icon: 'list' },
]

function useDismiss(
  open: boolean,
  close: () => void,
  ref: RefObject<HTMLDivElement | null>,
): void {
  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent): void => {
      if (!ref.current?.contains(event.target as Node)) close()
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, close, ref])
}

export function Toolbar({
  queryInput,
  searchRef,
  total,
  resultCount,
  searchPending,
  onQueryChange,
  onSubmitQuery,
  onClearQuery,
  sort,
  onSort,
  density,
  onDensity,
  activeCat,
  onClearCat,
  tags,
  tagDefs,
  tagCounts,
  onToggleTag,
  domains,
  domainCounts,
  onToggleDomain,
  tlds,
  tldCounts,
  onToggleTld,
  onClearFilters,
  hasFilters,
  unsafeView,
}: ToolbarProps) {
  const [filterOpen, setFilterOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)
  const [domainQuery, setDomainQuery] = useState('')
  const filterRef = useRef<HTMLDivElement>(null)
  const sortRef = useRef<HTMLDivElement>(null)

  useDismiss(filterOpen, () => setFilterOpen(false), filterRef)
  useDismiss(sortOpen, () => setSortOpen(false), sortRef)

  const selectedFilters = tags.length + domains.length + tlds.length + (activeCat ? 1 : 0)
  const visibleDomains = domainCounts
    .filter(([domain]) => domain.includes(domainQuery.toLowerCase()))
    .slice(0, 80)
  const selectedDomainSet = new Set(domains)
  const selectedTagSet = new Set(tags)
  const selectedTldSet = new Set(tlds)

  return (
    <div className="toolbar">
      <div className="toolbar-main">
        <label className="search-box">
          <span className="search-icon">
            <Icon name="search" size={17} />
          </span>
          <input
            ref={searchRef}
            type="search"
            value={queryInput}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                onSubmitQuery()
              }
            }}
            placeholder={
              unsafeView ? 'Search the blocklist' : `Search ${formatNumber(total)} links`
            }
            autoComplete="off"
            spellCheck={false}
            aria-label="Search links"
          />
          {searchPending ? (
            <span
              className="search-pending"
              title="Waiting for typing to pause"
              aria-label="Search pending"
            >
              <span />
              <span />
              <span />
            </span>
          ) : null}
          {queryInput ? (
            <button
              type="button"
              className="search-clear"
              onClick={onClearQuery}
              aria-label="Clear search"
            >
              <Icon name="close" size={14} />
            </button>
          ) : (
            <kbd className="key-hint">/</kbd>
          )}
        </label>

        <div className="toolbar-count" aria-live="polite">
          <strong>{formatNumber(resultCount)}</strong>
          <span>{unsafeView ? 'entries' : 'results'}</span>
          {!unsafeView ? <span className="toolbar-total">of {formatNumber(total)}</span> : null}
        </div>

        {!unsafeView ? (
          <div className="toolbar-controls">
            <div className="control-wrap" ref={filterRef}>
              <button
                type="button"
                className={`button control-button${filterOpen ? ' is-open' : ''}`}
                onClick={() => setFilterOpen((value) => !value)}
                aria-expanded={filterOpen}
              >
                <Icon name="filter" size={14} />
                <span>Filters</span>
                {selectedFilters > 0 ? (
                  <span className="control-badge">{selectedFilters}</span>
                ) : null}
              </button>
              {filterOpen ? (
                <div className="popover filter-popover" role="dialog" aria-label="Filters">
                  <div className="popover-head">
                    <span className="eyebrow">Filters</span>
                    <div className="popover-head-actions">
                      <button
                        type="button"
                        className="text-button"
                        onClick={onClearFilters}
                        disabled={!hasFilters}
                      >
                        Clear all
                      </button>
                      <button
                        type="button"
                        className="icon-button small"
                        onClick={() => setFilterOpen(false)}
                        aria-label="Close filters"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="filter-section">
                    <h3>Tags</h3>
                    <div className="filter-tags">
                      {tagDefs.map((tag) => {
                        const count = tagCounts.get(tag.id) ?? 0
                        const checked = selectedTagSet.has(tag.id)
                        return (
                          <label
                            key={tag.id}
                            className={`check-row${checked ? ' is-checked' : ''}`}
                            title={tag.description}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => onToggleTag(tag.id)}
                            />
                            <span>{tag.label}</span>
                            <span className="check-count">{formatNumber(count)}</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>

                  <div className="filter-section">
                    <h3>Top-level domains</h3>
                    <div className="tld-chips">
                      {tldCounts.slice(0, 24).map(([tld, count]) => {
                        const checked = selectedTldSet.has(tld)
                        return (
                          <button
                            key={tld}
                            type="button"
                            className={`tld-chip${checked ? ' is-active' : ''}`}
                            onClick={() => onToggleTld(tld)}
                            aria-pressed={checked}
                            title={`${formatNumber(count)} links on .${tld}`}
                          >
                            .{tld}
                            <span>{formatNumber(count)}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="filter-section">
                    <h3>Domains</h3>
                    <label className="mini-search">
                      <Icon name="search" size={13} />
                      <input
                        type="text"
                        value={domainQuery}
                        onChange={(event) => setDomainQuery(event.target.value)}
                        placeholder="Find a domain"
                      />
                    </label>
                    <div className="domain-list">
                      {visibleDomains.map(([domain, count]) => {
                        const checked = selectedDomainSet.has(domain)
                        return (
                          <label
                            key={domain}
                            className={`check-row mono-row${checked ? ' is-checked' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => onToggleDomain(domain)}
                            />
                            <span>{domain}</span>
                            <span className="check-count">{formatNumber(count)}</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="control-wrap" ref={sortRef}>
              <button
                type="button"
                className="button control-button sort-button"
                onClick={() => setSortOpen((value) => !value)}
                aria-expanded={sortOpen}
                title="Sort results"
              >
                <Icon name="sort" size={14} />
                <span className="sort-label">{SORT_LABELS[sort]}</span>
                <Icon name="chevron-down" size={11} />
              </button>
              {sortOpen ? (
                <div className="popover menu-popover" role="menu" aria-label="Sort results">
                  {(Object.keys(SORT_LABELS) as SortMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      role="menuitemradio"
                      aria-checked={sort === mode}
                      className={`menu-item${sort === mode ? ' is-active' : ''}`}
                      onClick={() => {
                        onSort(mode)
                        setSortOpen(false)
                      }}
                    >
                      <span>{SORT_LABELS[mode]}</span>
                      {sort === mode ? <Icon name="check" size={14} /> : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="density-toggle" role="group" aria-label="Card density">
              {DENSITIES.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={`density-button${density === entry.id ? ' is-active' : ''}`}
                  onClick={() => onDensity(entry.id)}
                  aria-pressed={density === entry.id}
                  title={`${entry.label} cards`}
                  aria-label={`${entry.label} cards`}
                >
                  <Icon name={entry.icon} size={15} />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {hasFilters && !unsafeView ? (
        <div className="filter-chips" aria-label="Active filters">
          {activeCat ? (
            <button type="button" className="active-chip" onClick={onClearCat}>
              <Icon name="panel-left" size={12} />
              <span>{activeCat.join(' / ')}</span>
              <Icon name="close" size={11} />
            </button>
          ) : null}
          {tags.map((tag) => (
            <button
              key={tag}
              type="button"
              className="active-chip"
              onClick={() => onToggleTag(tag)}
            >
              <Icon name="tag" size={12} />
              <span>{tagDefs.find((def) => def.id === tag)?.label ?? tag}</span>
              <Icon name="close" size={11} />
            </button>
          ))}
          {tlds.map((tld) => (
            <button
              key={`tld-${tld}`}
              type="button"
              className="active-chip mono"
              onClick={() => onToggleTld(tld)}
              title={`Top-level domain .${tld}`}
            >
              <Icon name="globe" size={12} />
              <span>.{tld}</span>
              <Icon name="close" size={11} />
            </button>
          ))}
          {domains.map((domain) => (
            <button
              key={domain}
              type="button"
              className="active-chip mono"
              onClick={() => onToggleDomain(domain)}
            >
              <Icon name="globe" size={12} />
              <span>{domain}</span>
              <Icon name="close" size={11} />
            </button>
          ))}
          <button type="button" className="text-button clear-chips" onClick={onClearFilters}>
            Clear all
          </button>
        </div>
      ) : null}
    </div>
  )
}
