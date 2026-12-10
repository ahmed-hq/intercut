import { useEffect, useRef, useState } from 'react'
import './TopBar.css'
import { BrandGlyph } from './icons.tsx'
import { useProject } from './store.ts'
import { ExportButton } from '../features/export/ExportButton.tsx'

/**
 * Figma: Top Bar (10037:1140). Mark + "Slideshow / Untitled", Export right.
 *
 * "Untitled" is the video's name, inline-editable: click it (or press Enter
 * while it's focused) to turn it into a same-size, auto-width input with its
 * text selected. Enter or blur saves; Escape cancels.
 */
export function TopBar() {
  const name = useProject((state) => state.name)
  const setName = useProject((state) => state.setName)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)
  const inputRef = useRef<HTMLInputElement>(null)
  const cancelledRef = useRef(false)

  useEffect(() => {
    document.title = name ? `${name} · Intercut` : 'Intercut'
  }, [name])

  useEffect(() => {
    if (!editing) return
    const input = inputRef.current
    input?.focus()
    input?.select()
  }, [editing])

  function startEditing() {
    setDraft(name)
    setEditing(true)
  }

  function commit() {
    setName(draft)
    setEditing(false)
  }

  function cancel() {
    cancelledRef.current = true
    setDraft(name)
    setEditing(false)
  }

  const displayName = name || 'Untitled'

  return (
    <header className="topbar">
      <div className="topbar__brand">
        <span className="topbar__mark">
          <BrandGlyph />
        </span>
        <span className="topbar__product">Slideshow</span>
        <span className="topbar__sep">/</span>
        {editing ? (
          <span className="topbar__title-sizer" data-value={draft || 'Untitled'}>
            <input
              ref={inputRef}
              type="text"
              className="topbar__title-input"
              value={draft}
              maxLength={60}
              aria-label="Video name"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                // Stop ⌘E / Space shortcuts (handled by window listeners
                // elsewhere) from firing while the name is being typed.
                event.stopPropagation()
                if (event.key === 'Enter') {
                  event.preventDefault()
                  commit()
                } else if (event.key === 'Escape') {
                  event.preventDefault()
                  cancel()
                }
              }}
              onBlur={() => {
                if (cancelledRef.current) {
                  cancelledRef.current = false
                  return
                }
                commit()
              }}
            />
          </span>
        ) : (
          <button
            type="button"
            className="topbar__project"
            onClick={startEditing}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                startEditing()
              }
            }}
          >
            {displayName}
          </button>
        )}
      </div>
      <ExportButton />
    </header>
  )
}
