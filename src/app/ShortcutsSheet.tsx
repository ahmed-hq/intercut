import { m } from 'motion/react'
import './ShortcutsSheet.css'
import { durations, springs } from '../styles/motion.ts'

const SHORTCUTS: readonly { keys: readonly string[]; label: string }[] = [
  { keys: ['Space'], label: 'Play / pause' },
  { keys: ['⌘', 'E'], label: 'Export MP4' },
  { keys: ['Delete'], label: 'Remove selected clip' },
  { keys: ['←', '→'], label: 'Select previous / next clip' },
  { keys: ['⇧', '←', '→'], label: 'Step one frame' },
  { keys: ['Home', 'End'], label: 'Jump to start / end' },
  { keys: ['Esc'], label: 'Deselect' },
  { keys: ['⌘', 'Z'], label: 'Undo' },
  { keys: ['⇧', '⌘', 'Z'], label: 'Redo' },
  { keys: ['?'], label: 'Shortcuts' },
]

/** A small overlay sheet listing every shortcut, opened with `?`. */
export function ShortcutsSheet({ onClose }: { onClose: () => void }) {
  return (
    <m.div
      className="shortcuts-scrim"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: durations.fast }}
      onClick={onClose}
    >
      <m.div
        className="shortcuts-sheet"
        role="dialog"
        aria-label="Keyboard shortcuts"
        initial={{ opacity: 0, y: 8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={springs.gentle}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="shortcuts-sheet__header">
          <h2 className="shortcuts-sheet__title">Shortcuts</h2>
          <button
            type="button"
            className="shortcuts-sheet__close"
            aria-label="Close"
            onClick={onClose}
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>
        <ul className="shortcuts-sheet__list">
          {SHORTCUTS.map((shortcut) => (
            <li key={shortcut.label} className="shortcuts-sheet__row">
              <span className="shortcuts-sheet__label">{shortcut.label}</span>
              <span className="shortcuts-sheet__keys">
                {shortcut.keys.map((key) => (
                  <kbd key={key} className="shortcuts-sheet__kbd">
                    {key}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </m.div>
    </m.div>
  )
}
