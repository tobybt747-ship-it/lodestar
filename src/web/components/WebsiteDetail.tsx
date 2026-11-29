import { useCallback, useEffect, useRef, useState } from 'react'
import type { ApiItem, SiteCheck, TagDef } from '../../shared/types'
import { domainOf, tldOf } from '../../shared/url'
import { fetchSiteCheck } from '../lib/api'
import { Favicon } from './Favicon'
import { Icon } from './Icon'

interface WebsiteDetailProps {
  item: ApiItem
  tagDefs: TagDef[]
  onClose: () => void
  onCopy: (item: ApiItem) => void
  onSelectCat: (path: string[]) => void
  onToggleTag: (id: string) => void
  onToggleDomain: (domain: string) => void
  onToggleTld: (tld: string) => void
  onUnsafeView: () => void
}

function tagLabel(id: string, defs: TagDef[]): string {
  return defs.find((def) => def.id === id)?.label ?? id
}

export function WebsiteDetail({
  item,
  tagDefs,
  onClose,
  onCopy,
  onSelectCat,
  onToggleTag,
  onToggleDomain,
  onToggleTld,
  onUnsafeView,
}: WebsiteDetailProps) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const checkController = useRef<AbortController | null>(null)
  const [check, setCheck] = useState<SiteCheck | null>(null)
  const [checking, setChecking] = useState(true)
  const [checkError, setCheckError] = useState<string | null>(null)
  const domain = domainOf(item.url)
  const tld = tldOf(domain)
  const starred = item.flags.includes('starred') || item.flags.includes('featured')

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const runCheck = useCallback(() => {
    checkController.current?.abort()
    const controller = new AbortController()
    checkController.current = controller
    setChecking(true)
    setCheckError(null)
    setCheck(null)
    void fetchSiteCheck(item.url, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setCheck(result)
        setChecking(false)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setCheckError(
          error instanceof Error ? error.message : 'The reachability check could not run.',
        )
        setChecking(false)
      })
  }, [item.url])

  useEffect(() => {
    runCheck()
    return () => checkController.current?.abort()
  }, [runCheck])

  const health = checking ? 'checking' : (check?.status ?? 'unknown')
  const healthLabel = checking
    ? 'Checking site'
    : health === 'up'
      ? 'Reachable'
      : health === 'down'
        ? 'No response'
        : 'Unsure'
  const healthDetail = checking
    ? 'Asking the site for a response from this machine…'
    : checkError
      ? checkError
      : check
        ? `${check.detail} ${check.latencyMs} ms.`
        : 'No reachability result.'

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="detail-head">
          <Favicon domain={domain} unsafe={Boolean(item.unsafe)} size={46} />
          <div className="detail-heading">
            <span className="eyebrow">Website details</span>
            <h2 id="detail-title">{item.title}</h2>
            <div className="detail-subline">
              <button
                type="button"
                className="detail-domain"
                onClick={() => {
                  onToggleDomain(domain)
                  onClose()
                }}
                title={`Filter to ${domain}`}
              >
                {domain}
              </button>
              {tld ? (
                <button
                  type="button"
                  className="detail-tld"
                  onClick={() => {
                    onToggleTld(tld)
                    onClose()
                  }}
                  title={`Filter to .${tld}`}
                >
                  .{tld}
                </button>
              ) : null}
              {starred ? (
                <span className="detail-flag">
                  <Icon name={item.flags.includes('featured') ? 'spark' : 'star'} size={11} />
                  Editor's pick
                </span>
              ) : null}
              {item.flags.includes('web') ? (
                <span className="detail-flag">
                  <Icon name="globe" size={11} />
                  Web
                </span>
              ) : null}
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close website details"
          >
            <Icon name="close" size={18} />
          </button>
        </header>

        {item.unsafe ? (
          <div className="detail-unsafe">
            <span>
              <Icon name="warning" size={16} />
            </span>
            <div>
              <strong>Matches an unsafe blocklist entry: {item.unsafe}</strong>
              <p>
                This URL appears both in the directory and in <span className="mono">unsafe.md</span>.
                It is shown with a warning rather than treated as a recommendation.
              </p>
              <button type="button" className="text-button" onClick={onUnsafeView}>
                Open the Unsafe / Avoid view
              </button>
            </div>
          </div>
        ) : null}

        <p className="detail-desc">
          {item.desc || 'The source directory does not include a description for this link.'}
        </p>

        <div className="detail-actions">
          <a
            className={`button ${item.unsafe ? 'danger-button' : 'primary'}`}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Icon name="external" size={14} />
            {item.unsafe ? 'Open anyway' : 'Open website'}
          </a>
          <button type="button" className="button" onClick={() => onCopy(item)}>
            <Icon name="copy" size={14} />
            Copy link
          </button>
          <button
            type="button"
            className="button ghost"
            onClick={() => {
              onToggleDomain(domain)
              onClose()
            }}
          >
            <Icon name="filter" size={13} />
            Filter domain
          </button>
        </div>

        <div
          className={`site-health is-${health}`}
          role="status"
          aria-live="polite"
          title={check?.checkedAt ? `Checked ${check.checkedAt}` : undefined}
        >
          <span className="health-light" aria-hidden="true" />
          <div className="health-copy">
            <span className="health-label">{healthLabel}</span>
            <span className="health-detail">{healthDetail}</span>
          </div>
          <button
            type="button"
            className="health-retry"
            onClick={runCheck}
            disabled={checking}
            title="Check reachability again"
          >
            <Icon name="refresh" size={13} className={checking ? 'spin' : undefined} />
            {checking ? 'Checking' : 'Recheck'}
          </button>
        </div>
        <p className="health-note">
          Local reachability probe — not a third-party Downdetector. A server response does not
          guarantee that a site works in a browser.
        </p>

        <div className="detail-url">
          <span className="eyebrow">URL</span>
          <code>{item.url}</code>
        </div>

        <section className="detail-section">
          <div className="detail-section-head">
            <span className="eyebrow">Categories</span>
            <span>{item.sections.length}</span>
          </div>
          <div className="detail-categories">
            {item.sections.map((path) => (
              <button
                type="button"
                key={path.join('\u001f')}
                className="detail-category"
                onClick={() => {
                  onSelectCat(path)
                  onClose()
                }}
              >
                <Icon name="panel-left" size={12} />
                {path.join(' / ')}
              </button>
            ))}
          </div>
        </section>

        {item.tags.length > 0 ? (
          <section className="detail-section">
            <div className="detail-section-head">
              <span className="eyebrow">Tags</span>
              <span>derived</span>
            </div>
            <div className="detail-tags">
              {item.tags.map((tag) => (
                <button
                  type="button"
                  key={tag.id}
                  className={`detail-tag${tag.confidence < 0.55 ? ' is-weak' : ''}`}
                  onClick={() => {
                    onToggleTag(tag.id)
                    onClose()
                  }}
                  title={`${tagLabel(tag.id, tagDefs)} — ${Math.round(tag.confidence * 100)}% confidence`}
                >
                  {tagLabel(tag.id, tagDefs)}
                  <span>{Math.round(tag.confidence * 100)}%</span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {item.aliases.length > 0 ? (
          <section className="detail-section">
            <div className="detail-section-head">
              <span className="eyebrow">Mirrors & alternates</span>
              <span>{item.aliases.length}</span>
            </div>
            <ul className="detail-link-list">
              {item.aliases.map((alias) => (
                <li key={alias.url}>
                  <a href={alias.url} target="_blank" rel="noopener noreferrer">
                    <span>
                      <strong>{alias.title}</strong>
                      <small>{domainOf(alias.url)}</small>
                    </span>
                    <Icon name="external" size={12} />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {item.links.length > 0 ? (
          <section className="detail-section">
            <div className="detail-section-head">
              <span className="eyebrow">Related links</span>
              <span>{item.links.length}</span>
            </div>
            <div className="detail-related">
              {item.links.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={link.url}
                >
                  {link.title}
                  <Icon name="external" size={10} />
                </a>
              ))}
            </div>
          </section>
        ) : null}

        <footer className="detail-foot">
          <Icon name="database" size={12} />
          Details come from the local FMHY snapshot. External links open in a new tab.
        </footer>
      </div>
    </div>
  )
}
