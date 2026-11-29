import { Icon } from './Icon'

interface EmptyStateProps {
  query: string
  hasFilters: boolean
  onClear: () => void
}

export function EmptyState({ query, hasFilters, onClear }: EmptyStateProps) {
  const title = query
    ? `No matches for “${query}”`
    : hasFilters
      ? 'No links in this view'
      : 'This view is empty'
  const copy = query
    ? 'Try fewer words, a different spelling, or clear a category or tag filter.'
    : hasFilters
      ? 'The filters are too narrow. Clear one to widen the search.'
      : 'FMHY may have reorganised this section. Refresh to pull the latest snapshot.'

  return (
    <div className="empty-state">
      <div className="empty-art" aria-hidden="true">
        <svg viewBox="0 0 180 140" width="180" height="140">
          <defs>
            <linearGradient id="empty-fade" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity=".28" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".04" />
            </linearGradient>
          </defs>
          <rect x="24" y="18" width="92" height="66" rx="12" fill="url(#empty-fade)" />
          <rect x="36" y="30" width="92" height="66" rx="12" className="empty-card-back" />
          <rect x="48" y="42" width="92" height="66" rx="12" className="empty-card-front" />
          <rect x="62" y="56" width="36" height="5" rx="2.5" className="empty-line-strong" />
          <rect x="62" y="68" width="62" height="4" rx="2" className="empty-line" />
          <rect x="62" y="78" width="48" height="4" rx="2" className="empty-line" />
          <circle cx="129" cy="101" r="24" className="empty-lens" />
          <path d="m146 118 14 14" className="empty-handle" />
          <path d="M120 101h18M129 92v18" className="empty-plus" />
        </svg>
      </div>
      <div className="empty-copy">
        <span className="eyebrow">Nothing to show</span>
        <h2>{title}</h2>
        <p>{copy}</p>
        <div className="empty-actions">
          <button type="button" className="button primary" onClick={onClear}>
            <Icon name="refresh" size={14} />
            Clear search and filters
          </button>
        </div>
      </div>
    </div>
  )
}
