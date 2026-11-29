import type { SyncStatus } from '../../shared/types'
import { absoluteTime, formatNumber } from '../lib/format'
import { Icon, Logo } from './Icon'

interface SyncScreenProps {
  status: SyncStatus | null
  error: string | null
  retrying: boolean
  onRetry: () => void
}

export function SyncScreen({ status, error, retrying, onRetry }: SyncScreenProps) {
  const failed = Boolean(error) || status?.status === 'error'

  return (
    <main className="sync-screen">
      <div className={`sync-orbit${failed ? ' is-failed' : ''}`} aria-hidden="true">
        <span className="orbit-ring orbit-one" />
        <span className="orbit-ring orbit-two" />
        <span className="orbit-dot" />
        <span className="orbit-logo">
          <Logo size={44} />
        </span>
      </div>

      <span className="eyebrow">{failed ? 'First sync incomplete' : 'Local index'}</span>
      <h1>{failed ? 'The first sync didn’t finish.' : 'Building your local index.'}</h1>
      <p className="sync-copy">
        {failed
          ? 'The server is still running. Check your connection, then retry — nothing is half-written, because each sync commits as one transaction.'
          : 'Fetching the FMHY markdown files, parsing every bullet, and writing a single SQLite snapshot. This happens once; afterwards the viewer works offline.'}
      </p>

      {failed && error ? <p className="sync-error">{error}</p> : null}

      {status ? (
        <dl className="sync-stats">
          <div>
            <dt>Links indexed</dt>
            <dd>{formatNumber(status.itemCount)}</dd>
          </div>
          <div>
            <dt>Source files</dt>
            <dd>{formatNumber(status.fileCount)}</dd>
          </div>
          <div>
            <dt>Last success</dt>
            <dd>{absoluteTime(status.lastSyncAt)}</dd>
          </div>
        </dl>
      ) : null}

      {!failed ? (
        <div className="sync-progress" role="progressbar" aria-label="First sync in progress">
          <span />
        </div>
      ) : null}

      <div className="sync-steps" aria-hidden="true">
        <span>Fetch docs/</span>
        <Icon name="chevron-right" size={11} />
        <span>Parse headings</span>
        <Icon name="chevron-right" size={11} />
        <span>Write SQLite</span>
        <Icon name="chevron-right" size={11} />
        <span>Serve</span>
      </div>

      {failed ? (
        <button type="button" className="button primary" onClick={onRetry} disabled={retrying}>
          <Icon name="refresh" size={15} className={retrying ? 'spin' : undefined} />
          {retrying ? 'Retrying sync' : 'Retry now'}
        </button>
      ) : (
        <p className="sync-hint">
          <Icon name="clock" size={13} />
          {status?.message ?? 'This usually takes a few seconds.'}
        </p>
      )}

      <p className="sync-attrib">
        Data from <a href="https://fmhy.net" target="_blank" rel="noreferrer">fmhy.net</a> · Apache-2.0
      </p>
    </main>
  )
}

interface ErrorScreenProps {
  message: string
  onRetry: () => void
}

export function ErrorScreen({ message, onRetry }: ErrorScreenProps) {
  return (
    <main className="sync-screen error-screen">
      <span className="error-mark" aria-hidden="true">
        <Icon name="warning" size={30} />
      </span>
      <span className="eyebrow">Local index unavailable</span>
      <h1>The index couldn’t load.</h1>
      <p className="sync-copy">
        The server is running, but the local database could not be read. Your previous snapshot has
        not been changed.
      </p>
      <p className="sync-error">{message}</p>
      <button type="button" className="button primary" onClick={onRetry}>
        <Icon name="refresh" size={15} />
        Try again
      </button>
      <p className="sync-attrib">
        Data from <a href="https://fmhy.net" target="_blank" rel="noreferrer">fmhy.net</a> · Apache-2.0
      </p>
    </main>
  )
}
