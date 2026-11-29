import { useEffect, useRef, useState } from 'react'
import type { SyncStatus } from '../../shared/types'
import { absoluteTime, formatNumber, relativeTime } from '../lib/format'
import { Icon, Logo } from './Icon'

interface HeaderProps {
  status: SyncStatus | null
  syncing: boolean
  staticMode: boolean
  theme: 'dark' | 'light'
  now: number
  onToggleTheme: () => void
  onRefresh: () => void
  onShortcuts: () => void
  onSettings: () => void
  onOpenDrawer: () => void
  onHome: () => void
}

export function Header({
  status,
  syncing,
  staticMode,
  theme,
  now,
  onToggleTheme,
  onRefresh,
  onShortcuts,
  onSettings,
  onOpenDrawer,
  onHome,
}: HeaderProps) {
  const [detailsOpen, setDetailsOpen] = useState(false)
  const detailsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!detailsOpen) return
    const onPointer = (event: MouseEvent): void => {
      if (!detailsRef.current?.contains(event.target as Node)) setDetailsOpen(false)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setDetailsOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [detailsOpen])

  const syncLabel = staticMode
    ? 'Static snapshot'
    : syncing
      ? 'Syncing index'
      : status?.status === 'error'
        ? 'Sync warning'
        : `Synced ${relativeTime(status?.lastSyncAt ?? null, now)}`
  const stateClass = staticMode
    ? 'is-idle'
    : syncing
      ? 'is-syncing'
      : status?.status === 'error'
        ? 'is-error'
        : 'is-idle'

  return (
    <header className="app-header">
      <div className="header-left">
        <button
          type="button"
          className="icon-button mobile-menu"
          onClick={onOpenDrawer}
          aria-label="Open categories"
          title="Categories"
        >
          <Icon name="menu" size={19} />
        </button>
        <button type="button" className="brand" onClick={onHome} aria-label="Lodestar home">
          <span className="brand-mark">
            <Logo size={30} />
          </span>
          <span className="brand-type">
            <span className="brand-kicker">FMHY</span>
            <span className="brand-name">Lodestar</span>
          </span>
        </button>
        <span className="header-rule" aria-hidden="true" />
        <span className="header-tagline">a local directory</span>
      </div>

      <div className="header-right">
        <div className="sync-wrap" ref={detailsRef}>
          <button
            type="button"
            className={`sync-pill ${stateClass}`}
            onClick={() => setDetailsOpen((value) => !value)}
            aria-expanded={detailsOpen}
            aria-label="Sync details"
          >
            <span className={`status-dot ${stateClass}`} aria-hidden="true" />
            <span className="sync-text">{syncLabel}</span>
            {status?.degraded ? (
              <span className="sync-warning" title="Showing the last successful snapshot">
                <Icon name="warning" size={12} />
              </span>
            ) : null}
          </button>
          {detailsOpen ? (
            <div className="popover status-popover" role="dialog" aria-label="Sync details">
              <div className="popover-head">
                <span className="eyebrow">Index status</span>
                <button
                  type="button"
                  className="icon-button small"
                  onClick={() => setDetailsOpen(false)}
                  aria-label="Close sync details"
                >
                  <Icon name="close" size={14} />
                </button>
              </div>
              <dl className="status-list">
                <div>
                  <dt>Last success</dt>
                  <dd>{absoluteTime(status?.lastSyncAt ?? null)}</dd>
                </div>
                <div>
                  <dt>Last attempt</dt>
                  <dd>{absoluteTime(status?.lastAttemptAt ?? null)}</dd>
                </div>
                <div>
                  <dt>Links</dt>
                  <dd>{formatNumber(status?.itemCount ?? 0)}</dd>
                </div>
                <div>
                  <dt>Source files</dt>
                  <dd>{formatNumber(status?.fileCount ?? 0)}</dd>
                </div>
                <div>
                  <dt>Commit</dt>
                  <dd className="mono">{status?.commitSha?.slice(0, 10) ?? 'unknown'}</dd>
                </div>
                <div>
                  <dt>Last duration</dt>
                  <dd>{status?.durationMs ? `${status.durationMs} ms` : '—'}</dd>
                </div>
              </dl>
              {status?.message ? <p className="status-message">{status.message}</p> : null}
              {status?.degraded ? (
                <p className="status-warning">
                  <Icon name="warning" size={13} /> A sync failed. The last good snapshot is still
                  being served.
                </p>
              ) : null}
              <div className="popover-foot">
                <span>
                  Source <span className="mono">fmhy/edit</span>
                </span>
                <span>Local index</span>
              </div>
            </div>
          ) : null}
        </div>

        <div className="count-pill" title="Unique links in the local index">
          <Icon name="database" size={14} />
          <span>{formatNumber(status?.itemCount ?? 0)}</span>
          <span className="count-label">links</span>
        </div>

        {!staticMode ? (
          <button
            type="button"
            className="button refresh-button"
            onClick={onRefresh}
            disabled={syncing}
            title="Check for changes now"
          >
            <Icon name="refresh" size={15} className={syncing ? 'spin' : undefined} />
            <span>{syncing ? 'Syncing' : 'Refresh now'}</span>
          </button>
        ) : null}

        <button
          type="button"
          className="icon-button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme (t)`}
        >
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17} />
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={onSettings}
          aria-label="Appearance settings"
          title="Appearance settings"
        >
          <Icon name="settings" size={17} />
        </button>
        <button
          type="button"
          className="icon-button shortcut-button"
          onClick={onShortcuts}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
        >
          <Icon name="keyboard" size={17} />
        </button>
      </div>
    </header>
  )
}
