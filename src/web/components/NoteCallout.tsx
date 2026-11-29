import { useEffect, useRef, useState } from 'react'
import type { ApiNote } from '../../shared/types'
import { pathMatches } from '../lib/urlState'
import { Icon } from './Icon'

interface NoteCalloutProps {
  notes: ApiNote[]
  activeCat: string[] | null
}

export function NoteCallout({ notes, activeCat }: NoteCalloutProps) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent): void => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!activeCat || activeCat.length === 0) return null
  const relevant = notes.filter((note) => pathMatches(note.path, activeCat))
  if (relevant.length === 0) return null

  const first = relevant[0]
  if (!first) return null

  return (
    <div className="note-wrap" ref={wrapRef}>
      <div className="note-bar">
        <span className="note-icon">
          <Icon name="info" size={14} />
        </span>
        <div className="note-copy">
          <span className="note-label">Section note</span>
          <p>{first.text}</p>
        </div>
        {relevant.length > 1 ? (
          <button
            type="button"
            className="button ghost small"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
          >
            {relevant.length} notes
            <Icon name="chevron-down" size={11} />
          </button>
        ) : (
          <span className="note-source">{first.path[first.path.length - 1]}</span>
        )}
      </div>
      {open ? (
        <div className="popover notes-popover" role="dialog" aria-label="Section notes">
          <div className="popover-head">
            <span className="eyebrow">Section notes</span>
            <button
              type="button"
              className="icon-button small"
              onClick={() => setOpen(false)}
              aria-label="Close notes"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
          <div className="notes-list">
            {relevant.map((note) => (
              <article key={note.id} className="note-item">
                <span className="note-path">{note.path.slice(1).join(' / ') || note.path[0]}</span>
                <p>{note.text}</p>
              </article>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
