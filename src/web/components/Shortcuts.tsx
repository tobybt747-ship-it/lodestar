import { useEffect, useRef } from 'react'
import { Icon } from './Icon'

interface ShortcutsProps {
  open: boolean
  onClose: () => void
}

const ROWS: Array<{ keys: string[]; label: string }> = [
  { keys: ['/'], label: 'Focus search' },
  { keys: ['Esc'], label: 'Clear search or close a panel' },
  { keys: ['j'], label: 'Select the next result' },
  { keys: ['k'], label: 'Select the previous result' },
  { keys: ['↑', '↓'], label: 'Move through results' },
  { keys: ['Enter'], label: 'Open details for the selected link' },
  { keys: ['o'], label: 'Open the selected site in a new tab' },
  { keys: ['c'], label: 'Copy the selected link' },
  { keys: ['t'], label: 'Toggle dark / light theme' },
  { keys: ['?'], label: 'Show this shortcut sheet' },
]

export function Shortcuts({ open, onClose }: ShortcutsProps) {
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
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal shortcuts-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="eyebrow">Keyboard</span>
            <h2 id="shortcuts-title">Move without the mouse</h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close shortcut sheet"
          >
            <Icon name="close" size={17} />
          </button>
        </div>
        <div className="shortcut-grid">
          {ROWS.map((row) => (
            <div className="shortcut-row" key={row.label}>
              <span className="shortcut-keys">
                {row.keys.map((key) => (
                  <kbd key={key}>{key}</kbd>
                ))}
              </span>
              <span>{row.label}</span>
            </div>
          ))}
        </div>
        <p className="modal-foot">
          Single-key shortcuts are paused while you are typing in the search field.
        </p>
      </div>
    </div>
  )
}
