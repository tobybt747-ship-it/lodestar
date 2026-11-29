import { useState, type CSSProperties } from 'react'
import { Icon } from './Icon'

const failedDomains = new Set<string>()

function hueFor(domain: string): number {
  let hash = 0
  for (let i = 0; i < domain.length; i += 1) {
    hash = (hash * 31 + domain.charCodeAt(i)) % 360
  }
  return hash
}

interface FaviconProps {
  domain: string
  unsafe?: boolean
  size?: number
}

/**
 * Favicons are fetched directly from the site, never from a third-party
 * favicon service. Only visible, virtualised cards load one. Every failure
 * falls back to a deterministic monogram, and failed domains are remembered
 * for the session so we do not retry them on every scroll.
 */
export function Favicon({ domain, unsafe = false, size = 30 }: FaviconProps) {
  const [failed, setFailed] = useState(() => !domain || failedDomains.has(domain))
  const [loaded, setLoaded] = useState(false)
  const letter = domain.replace(/^www\./, '').charAt(0).toUpperCase() || '·'
  const hue = hueFor(domain)

  return (
    <span
      className={`favicon${unsafe ? ' favicon-unsafe' : ''}${loaded ? ' has-image' : ''}`}
      style={{ '--favicon-size': `${size}px`, '--favicon-hue': String(hue) } as CSSProperties}
      aria-hidden="true"
    >
      <span className="favicon-letter">{unsafe ? <Icon name="warning" size={size * 0.55} /> : letter}</span>
      {!unsafe && !failed ? (
        <img
          src={`https://${domain}/favicon.ico`}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="favicon-image"
          onLoad={() => setLoaded(true)}
          onError={() => {
            failedDomains.add(domain)
            setFailed(true)
          }}
        />
      ) : null}
    </span>
  )
}
