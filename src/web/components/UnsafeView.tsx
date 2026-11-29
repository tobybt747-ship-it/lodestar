import type { ApiUnsafeSite } from '../../shared/types'
import { highlight } from '../lib/highlight'
import { Icon } from './Icon'

interface UnsafeViewProps {
  sites: ApiUnsafeSite[]
  query: string
  terms: string[]
  loading: boolean
  error: string | null
  onClear: () => void
  onRetry: () => void
}

function sectionLabel(site: ApiUnsafeSite): string {
  return site.section.slice(1).join(' / ') || site.section[0] || 'Unsafe'
}

function matches(site: ApiUnsafeSite, query: string): boolean {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return true
  const text = [
    site.name,
    ...site.aliases,
    site.description,
    site.section.join(' '),
  ]
    .join(' ')
    .toLowerCase()
  return terms.every((term) => text.includes(term))
}

export function UnsafeView({
  sites,
  query,
  terms,
  loading,
  error,
  onClear,
  onRetry,
}: UnsafeViewProps) {
  const filtered = sites.filter((site) => matches(site, query))
  const groups = new Map<string, ApiUnsafeSite[]>()
  for (const site of filtered) {
    const label = sectionLabel(site)
    const list = groups.get(label) ?? []
    list.push(site)
    groups.set(label, list)
  }

  return (
    <div className="unsafe-pane">
      <div className="unsafe-banner">
        <span className="unsafe-banner-icon">
          <Icon name="shield" size={20} />
        </span>
        <div>
          <h2>Unsafe / Avoid</h2>
          <p>
            Imported from <span className="mono">unsafe.md</span>. These sites are reported as
            untrusted, scam or malware-linked. They are excluded from normal results by default and
            are never presented as recommendations. The list is shown for awareness only.
          </p>
        </div>
        <span className="unsafe-total">{filtered.length} entries</span>
      </div>

      {loading ? (
        <div className="unsafe-loading">
          {Array.from({ length: 6 }, (_, index) => (
            <div className="unsafe-skeleton" key={index} />
          ))}
        </div>
      ) : error ? (
        <div className="unsafe-empty">
          <Icon name="warning" size={24} />
          <h3>The blocklist could not be loaded</h3>
          <p>{error}</p>
          <button type="button" className="button primary" onClick={onRetry}>
            <Icon name="refresh" size={14} />
            Retry
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="unsafe-empty">
          <Icon name="search" size={24} />
          <h3>No blocklist entries match</h3>
          <p>Try a different name, or clear the search.</p>
          <button type="button" className="button primary" onClick={onClear}>
            Clear search
          </button>
        </div>
      ) : (
        <div className="unsafe-groups">
          {Array.from(groups.entries()).map(([label, entries]) => (
            <section className="unsafe-group" key={label}>
              <div className="unsafe-group-head">
                <h3>{label}</h3>
                <span>{entries.length}</span>
              </div>
              <div className="unsafe-rows">
                {entries.map((site) => {
                  const aliases = site.aliases.filter((alias) => alias !== site.name)
                  return (
                    <article
                      className={`unsafe-row${site.danger ? ' is-danger' : ' is-reference'}`}
                      key={site.id}
                    >
                      <span className="unsafe-row-icon">
                        <Icon name={site.danger ? 'warning' : 'info'} size={16} />
                      </span>
                      <div className="unsafe-row-main">
                        <div className="unsafe-row-title">
                          <h4>{highlight(site.name, terms)}</h4>
                          <span className={`unsafe-flag${site.danger ? ' danger' : ''}`}>
                            {site.danger ? 'Blocklisted' : 'Reference list'}
                          </span>
                        </div>
                        {aliases.length > 0 ? (
                          <p className="unsafe-aliases">
                            Also listed as{' '}
                            {aliases.map((alias, index) => (
                              <span key={alias}>
                                {index > 0 ? ', ' : null}
                                {highlight(alias, terms)}
                              </span>
                            ))}
                          </p>
                        ) : null}
                        {site.description ? (
                          <p className="unsafe-reason">{highlight(site.description, terms)}</p>
                        ) : null}
                      </div>
                      <div className="unsafe-row-side">
                        <span className="unsafe-section">{highlight(label, terms)}</span>
                        {site.url ? (
                          <a
                            className="unsafe-link"
                            href={site.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Reference
                            <Icon name="external" size={11} />
                          </a>
                        ) : null}
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
