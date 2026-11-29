import { useEffect, useRef, type CSSProperties } from 'react'
import type { Density } from '../lib/urlState'
import type {
  AccentChoice,
  Appearance,
  FontChoice,
  ThemePreference,
} from '../lib/appearance'
import { Icon } from './Icon'

interface SettingsPanelProps {
  open: boolean
  onClose: () => void
  appearance: Appearance
  effectiveTheme: 'dark' | 'light'
  density: Density
  onTheme: (theme: ThemePreference) => void
  onFont: (font: FontChoice) => void
  onAccent: (accent: AccentChoice) => void
  onDensity: (density: Density) => void
  onReduceMotion: (reduce: boolean) => void
  onReset: () => void
}

const THEMES: Array<{
  id: ThemePreference
  label: string
  detail: string
  icon: 'moon' | 'sun' | 'monitor'
}> = [
  { id: 'dark', label: 'Dark', detail: 'Ink & signal', icon: 'moon' },
  { id: 'light', label: 'Light', detail: 'Warm paper', icon: 'sun' },
  { id: 'system', label: 'System', detail: 'Follow the OS', icon: 'monitor' },
]

const ACCENTS: Array<{ id: AccentChoice; label: string; color: string }> = [
  { id: 'teal', label: 'Signal teal', color: '#6ee7d7' },
  { id: 'amber', label: 'Amber', color: '#f2bd63' },
  { id: 'violet', label: 'Violet', color: '#b7a6ff' },
  { id: 'rose', label: 'Rose', color: '#ff91a6' },
  { id: 'blue', label: 'Blue', color: '#7cc4ff' },
]

const FONTS: Array<{
  id: FontChoice
  label: string
  detail: string
  className: string
}> = [
  { id: 'geist', label: 'Geist', detail: 'Modern grotesk', className: 'type-geist' },
  {
    id: 'instrument',
    label: 'Instrument Sans',
    detail: 'Softer, warmer sans',
    className: 'type-instrument',
  },
  {
    id: 'newsreader',
    label: 'Newsreader',
    detail: 'Editorial serif',
    className: 'type-newsreader',
  },
  { id: 'system', label: 'System', detail: 'Your OS font', className: 'type-system' },
]

const DENSITIES: Array<{ id: Density; label: string; icon: 'grid' | 'compact' | 'list' }> = [
  { id: 'comfortable', label: 'Comfortable', icon: 'grid' },
  { id: 'compact', label: 'Compact', icon: 'compact' },
  { id: 'list', label: 'List', icon: 'list' },
]

export function SettingsPanel({
  open,
  onClose,
  appearance,
  effectiveTheme,
  density,
  onTheme,
  onFont,
  onAccent,
  onDensity,
  onReduceMotion,
  onReset,
}: SettingsPanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="settings-backdrop" onMouseDown={onClose}>
      <aside
        className="settings-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="settings-head">
          <div>
            <span className="eyebrow">Preferences</span>
            <h2 id="settings-title">Set the mood.</h2>
            <p>Stored locally on this machine. No account, no sync.</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close settings"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="settings-body">
          <section className="settings-section">
            <div className="settings-label">
              <span className="eyebrow">Theme</span>
              <span>{effectiveTheme === 'dark' ? 'Dark active' : 'Light active'}</span>
            </div>
            <div className="theme-options">
              {THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={`theme-option${appearance.theme === theme.id ? ' is-active' : ''}`}
                  onClick={() => onTheme(theme.id)}
                  aria-pressed={appearance.theme === theme.id}
                >
                  <span className="theme-icon">
                    <Icon name={theme.icon} size={17} />
                  </span>
                  <strong>{theme.label}</strong>
                  <small>{theme.detail}</small>
                </button>
              ))}
            </div>
          </section>

          <section className="settings-section">
            <div className="settings-label">
              <span className="eyebrow">Accent</span>
              <span>{ACCENTS.find((accent) => accent.id === appearance.accent)?.label}</span>
            </div>
            <div className="accent-options">
              {ACCENTS.map((accent) => (
                <button
                  key={accent.id}
                  type="button"
                  className={`accent-swatch${appearance.accent === accent.id ? ' is-active' : ''}`}
                  style={{ '--swatch': accent.color } as CSSProperties}
                  onClick={() => onAccent(accent.id)}
                  aria-label={accent.label}
                  aria-pressed={appearance.accent === accent.id}
                  title={accent.label}
                >
                  <span />
                </button>
              ))}
            </div>
          </section>

          <section className="settings-section">
            <div className="settings-label">
              <span className="eyebrow">Typeface</span>
              <span>Interface font</span>
            </div>
            <div className="font-options">
              {FONTS.map((font) => (
                <button
                  key={font.id}
                  type="button"
                  className={`font-option${appearance.font === font.id ? ' is-active' : ''}`}
                  onClick={() => onFont(font.id)}
                  aria-pressed={appearance.font === font.id}
                >
                  <span className={`font-preview ${font.className}`}>Ag</span>
                  <span className="font-copy">
                    <strong>{font.label}</strong>
                    <small>{font.detail}</small>
                  </span>
                  {appearance.font === font.id ? (
                    <span className="font-check">
                      <Icon name="check" size={13} />
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </section>

          <section className="settings-section">
            <div className="settings-label">
              <span className="eyebrow">Comfort</span>
              <span>Reading options</span>
            </div>
            <div className="density-options" role="group" aria-label="Card density">
              {DENSITIES.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={`density-option${density === entry.id ? ' is-active' : ''}`}
                  onClick={() => onDensity(entry.id)}
                  aria-pressed={density === entry.id}
                >
                  <Icon name={entry.icon} size={16} />
                  <span>{entry.label}</span>
                </button>
              ))}
            </div>
            <div className="motion-row">
              <div>
                <strong>Reduce motion</strong>
                <small>Turn off the orbit, shimmer and card transitions.</small>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={appearance.reduceMotion}
                className={`switch${appearance.reduceMotion ? ' is-on' : ''}`}
                onClick={() => onReduceMotion(!appearance.reduceMotion)}
                aria-label="Reduce motion"
              >
                <span />
              </button>
            </div>
          </section>

          <div className="settings-footer">
            <button type="button" className="button ghost small" onClick={onReset}>
              <Icon name="refresh" size={13} />
              Reset appearance
            </button>
            <span className="mono">lodestar / local</span>
          </div>
        </div>
      </aside>
    </div>
  )
}
