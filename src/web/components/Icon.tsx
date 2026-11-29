import type { ReactNode } from 'react'

export type IconName =
  | 'search'
  | 'close'
  | 'chevron-right'
  | 'chevron-down'
  | 'sun'
  | 'moon'
  | 'refresh'
  | 'grid'
  | 'compact'
  | 'list'
  | 'keyboard'
  | 'filter'
  | 'warning'
  | 'arrow-up'
  | 'menu'
  | 'star'
  | 'globe'
  | 'check'
  | 'copy'
  | 'external'
  | 'link'
  | 'clock'
  | 'database'
  | 'shield'
  | 'info'
  | 'arrow-right'
  | 'spark'
  | 'trash'
  | 'tag'
  | 'sort'
  | 'panel-left'
  | 'eye'
  | 'lock'
  | 'settings'
  | 'monitor'

interface IconProps {
  name: IconName
  size?: number
  strokeWidth?: number
  className?: string | undefined
}

function paths(name: IconName): ReactNode {
  switch (name) {
    case 'search':
      return (
        <>
          <circle cx="10.8" cy="10.8" r="6.6" />
          <path d="m15.7 15.7 4.1 4.1" />
        </>
      )
    case 'close':
      return <path d="M6 6l12 12M18 6 6 18" />
    case 'chevron-right':
      return <path d="m9.5 6.5 5.5 5.5-5.5 5.5" />
    case 'chevron-down':
      return <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />
    case 'sun':
      return (
        <>
          <circle cx="12" cy="12" r="3.6" />
          <path d="M12 2.6v2.1M12 19.3v2.1M4.4 4.4l1.5 1.5M18.1 18.1l1.5 1.5M2.6 12h2.1M19.3 12h2.1M4.4 19.6l1.5-1.5M18.1 5.9l1.5-1.5" />
        </>
      )
    case 'moon':
      return <path d="M20.3 14.4A8.6 8.6 0 0 1 9.6 3.7a8.7 8.7 0 1 0 10.7 10.7Z" />
    case 'refresh':
      return (
        <>
          <path d="M20 11.3a8 8 0 1 0-2.2 6.1" />
          <path d="M20 4.6v6.7h-6.7" />
        </>
      )
    case 'grid':
      return (
        <>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
        </>
      )
    case 'compact':
      return (
        <>
          <rect x="3.5" y="3.8" width="7.5" height="4.3" rx="1.2" />
          <rect x="13" y="3.8" width="7.5" height="4.3" rx="1.2" />
          <rect x="3.5" y="9.9" width="7.5" height="4.3" rx="1.2" />
          <rect x="13" y="9.9" width="7.5" height="4.3" rx="1.2" />
          <rect x="3.5" y="16" width="7.5" height="4.3" rx="1.2" />
          <rect x="13" y="16" width="7.5" height="4.3" rx="1.2" />
        </>
      )
    case 'list':
      return (
        <>
          <path d="M4.5 6.5h15M4.5 12h15M4.5 17.5h15" />
        </>
      )
    case 'keyboard':
      return (
        <>
          <rect x="2.8" y="6" width="18.4" height="12" rx="2.2" />
          <path d="M6.5 10h.1M10 10h.1M13.5 10h.1M17 10h.1M6.5 13.4h.1M10 13.4h.1M13.5 13.4h.1M17 13.4h.1M8.5 16h7" />
        </>
      )
    case 'filter':
      return <path d="M4 5.5h16l-6.1 7.1v5.6l-3.8 1.8v-7.4Z" />
    case 'warning':
      return (
        <>
          <path d="M12 3.6 21 19.5H3Z" />
          <path d="M12 9v4.4M12 16.8h.01" />
        </>
      )
    case 'arrow-up':
      return <path d="M12 19V5M6.3 10.7 12 5l5.7 5.7" />
    case 'menu':
      return <path d="M4 7h16M4 12h16M4 17h16" />
    case 'star':
      return (
        <path
          fill="currentColor"
          stroke="none"
          d="m12 3.4 2.5 5.4 5.9.7-4.4 4 1.2 5.8L12 16.4l-5.2 2.9 1.2-5.8-4.4-4 5.9-.7Z"
        />
      )
    case 'globe':
      return (
        <>
          <circle cx="12" cy="12" r="8.6" />
          <path d="M3.6 12h16.8M12 3.4c2.2 2.3 3.4 5.3 3.4 8.6s-1.2 6.3-3.4 8.6c-2.2-2.3-3.4-5.3-3.4-8.6S9.8 5.7 12 3.4Z" />
        </>
      )
    case 'check':
      return <path d="m4.8 12.5 4.4 4.4L19.4 6.7" />
    case 'copy':
      return (
        <>
          <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
          <path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
        </>
      )
    case 'external':
      return (
        <>
          <path d="M13.5 4.5h6v6M19 5l-8.2 8.2" />
          <path d="M18 14v4.5a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2H10" />
        </>
      )
    case 'link':
      return (
        <>
          <path d="M10.2 13.8a3.8 3.8 0 0 0 5.4 0l2.6-2.6a3.8 3.8 0 1 0-5.4-5.4l-1.4 1.4" />
          <path d="M13.8 10.2a3.8 3.8 0 0 0-5.4 0l-2.6 2.6a3.8 3.8 0 1 0 5.4 5.4l1.4-1.4" />
        </>
      )
    case 'clock':
      return (
        <>
          <circle cx="12" cy="12" r="8.6" />
          <path d="M12 7.3V12l3.2 2" />
        </>
      )
    case 'database':
      return (
        <>
          <ellipse cx="12" cy="5.8" rx="7.8" ry="3" />
          <path d="M4.2 5.8v12.4c0 1.7 3.5 3 7.8 3s7.8-1.3 7.8-3V5.8M4.2 12c0 1.7 3.5 3 7.8 3s7.8-1.3 7.8-3" />
        </>
      )
    case 'shield':
      return (
        <>
          <path d="M12 3.2 19 6v5.4c0 4.3-2.8 7.6-7 9.4-4.2-1.8-7-5.1-7-9.4V6Z" />
          <path d="m8.8 11.8 2.2 2.2 4.3-4.3" />
        </>
      )
    case 'info':
      return (
        <>
          <circle cx="12" cy="12" r="8.6" />
          <path d="M12 10.8v5.1M12 7.7h.01" />
        </>
      )
    case 'arrow-right':
      return <path d="M4.5 12h15M14 6.5l5.5 5.5-5.5 5.5" />
    case 'spark':
      return (
        <path
          fill="currentColor"
          stroke="none"
          d="M12 2.8c.5 4.6 2.4 6.5 7 7-4.6.5-6.5 2.4-7 7-.5-4.6-2.4-6.5-7-7 4.6-.5 6.5-2.4 7-7Z"
        />
      )
    case 'trash':
      return (
        <>
          <path d="M4.5 6.5h15M9.5 6.5V4.8h5v1.7M6.5 6.5l.9 13h9.2l.9-13M10 10.5v5.5M14 10.5v5.5" />
        </>
      )
    case 'tag':
      return (
        <>
          <path d="M3.8 11.2V4.5h6.7l9.7 9.7-6 6Z" />
          <circle cx="8" cy="8" r="1.3" fill="currentColor" stroke="none" />
        </>
      )
    case 'sort':
      return <path d="M7 4.5v15M3.5 8 7 4.5 10.5 8M17 19.5v-15M13.5 16l3.5 3.5 3.5-3.5" />
    case 'panel-left':
      return (
        <>
          <rect x="3.2" y="4.2" width="17.6" height="15.6" rx="2.2" />
          <path d="M9.3 4.2v15.6" />
        </>
      )
    case 'eye':
      return (
        <>
          <path d="M2.8 12s3.4-6 9.2-6 9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6Z" />
          <circle cx="12" cy="12" r="2.2" />
        </>
      )
    case 'lock':
      return (
        <>
          <rect x="5" y="10" width="14" height="10" rx="2" />
          <path d="M8.2 10V7.8a3.8 3.8 0 0 1 7.6 0V10" />
        </>
      )
    case 'settings':
      return (
        <>
          <path d="M4 7h5M13 7h7M4 12h9M17 12h3M4 17h3M11 17h9" />
          <circle cx="11" cy="7" r="2" />
          <circle cx="15" cy="12" r="2" />
          <circle cx="9" cy="17" r="2" />
        </>
      )
    case 'monitor':
      return (
        <>
          <rect x="3.5" y="4.5" width="17" height="12" rx="2" />
          <path d="M9 20h6M12 16.5V20" />
        </>
      )
  }
}

export function Icon({ name, size = 18, strokeWidth = 1.6, className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths(name)}
    </svg>
  )
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg
      className="logo-glyph"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="32" cy="32" r="22" fill="none" stroke="currentColor" strokeOpacity=".22" />
      <path
        d="M32 9.5 37.4 26.6 54.5 32 37.4 37.4 32 54.5 26.6 37.4 9.5 32 26.6 26.6Z"
        fill="currentColor"
      />
      <circle cx="32" cy="32" r="4.6" className="logo-core" />
    </svg>
  )
}
