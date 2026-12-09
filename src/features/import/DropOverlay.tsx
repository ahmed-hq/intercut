import { m } from 'motion/react'
import './DropOverlay.css'
import { durations } from '../../styles/motion.ts'

/** A quiet full-page scrim shown while a file drag is over the window. */
export function DropOverlay() {
  return (
    <m.div
      className="drop-overlay"
      aria-hidden="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: durations.fast }}
    >
      <p className="drop-overlay__label">Drop to add photos</p>
    </m.div>
  )
}
