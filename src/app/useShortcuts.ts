import { useEffect } from 'react'
import { useProject } from './store.ts'
import { FRAME_DURATION, roundToFrames, totalDuration } from '../lib/duration.ts'

/** Never act on a shortcut while the user is typing somewhere (a name, a duration chip). */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable
}

/**
 * A clip's own image element handles bare ArrowLeft/ArrowRight itself (to
 * swap its position — see Clip.tsx) while it has focus, so the global
 * "step selection" shortcut below must back off while that's the case.
 */
function clipHasFocus(): boolean {
  const active = document.activeElement
  return active instanceof HTMLElement && active.classList.contains('clip__image')
}

function stepSelection(direction: -1 | 1) {
  const { slides, selectedId, select } = useProject.getState()
  if (slides.length === 0) return
  const currentIndex = selectedId ? slides.findIndex((slide) => slide.id === selectedId) : -1
  const nextIndex =
    currentIndex === -1
      ? direction === 1
        ? 0
        : slides.length - 1
      : Math.min(Math.max(0, currentIndex + direction), slides.length - 1)
  select(slides[nextIndex]!.id)
}

/**
 * Editor-wide keyboard shortcuts (Space and ⌘E live next to the controls
 * they operate — the play button and Export — and are unaffected by this
 * hook). Delete/Backspace, arrow-key selection and frame stepping, Home/End,
 * Escape, undo/redo, and `?` for the shortcuts sheet.
 *
 * While the shortcuts sheet is open, only `?` and Escape do anything (close
 * it) — everything else is suppressed so reading the sheet can't also
 * delete a clip or move the playhead.
 */
export function useShortcuts(helpOpen: boolean, setHelpOpen: (open: boolean) => void) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (isTypingTarget(event.target)) return

      if (event.key === '?') {
        event.preventDefault()
        setHelpOpen(!helpOpen)
        return
      }
      if (helpOpen) {
        if (event.key === 'Escape') {
          event.preventDefault()
          setHelpOpen(false)
        }
        return
      }

      const meta = event.metaKey || event.ctrlKey
      if (meta && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) useProject.getState().redo()
        else useProject.getState().undo()
        return
      }
      if (meta && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        useProject.getState().redo()
        return
      }

      const { slides, selectedId, defaultDuration, time } = useProject.getState()
      if (slides.length === 0) return

      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
        event.preventDefault()
        useProject.getState().remove(selectedId)
        return
      }
      if (event.key === 'Escape') {
        if (selectedId) {
          event.preventDefault()
          useProject.getState().select(null)
        }
        return
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        const direction = event.key === 'ArrowLeft' ? -1 : 1
        if (event.shiftKey) {
          event.preventDefault()
          useProject.getState().seek(roundToFrames(time + direction * FRAME_DURATION))
          return
        }
        if (clipHasFocus()) return
        event.preventDefault()
        stepSelection(direction)
        return
      }
      if (event.key === 'Home') {
        event.preventDefault()
        useProject.getState().seek(0)
        return
      }
      if (event.key === 'End') {
        event.preventDefault()
        useProject.getState().seek(totalDuration(slides, defaultDuration))
        return
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [helpOpen, setHelpOpen])
}
