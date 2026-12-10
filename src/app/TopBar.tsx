import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import './TopBar.css'
import { BrandGlyph, MoreHorizontal } from './icons.tsx'
import { useProject } from './store.ts'
import { ExportButton } from '../features/export/ExportButton.tsx'
import { durations, ease, pressTap, springs } from '../styles/motion.ts'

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
  const newProject = useProject((state) => state.newProject)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)
  const [menuOpen, setMenuOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const cancelledRef = useRef(false)

  useEffect(() => {
    if (!menuOpen) return
    function onPointerDown(event: PointerEvent) {
      if (menuRef.current?.contains(event.target as Node)) return
      setMenuOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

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
      <div className="topbar__actions">
        <div className="topbar__menu" ref={menuRef}>
          <m.button
            type="button"
            className="topbar__menu-trigger"
            aria-label="More actions"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            whileTap={pressTap}
            transition={springs.press}
          >
            <MoreHorizontal size={18} />
          </m.button>
          <AnimatePresence>
            {menuOpen ? (
              <m.div
                className="topbar__menu-panel"
                role="menu"
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: durations.fast, ease }}
              >
                <button
                  type="button"
                  role="menuitem"
                  className="topbar__menu-item"
                  onClick={() => {
                    setMenuOpen(false)
                    newProject()
                  }}
                >
                  New
                </button>
              </m.div>
            ) : null}
          </AnimatePresence>
        </div>
        <ExportButton />
      </div>
    </header>
  )
}
