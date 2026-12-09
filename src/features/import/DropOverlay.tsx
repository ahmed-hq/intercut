import './DropOverlay.css'

/** A quiet full-page scrim shown while a file drag is over the window. */
export function DropOverlay({ active }: { active: boolean }) {
  if (!active) return null

  return (
    <div className="drop-overlay" aria-hidden="true">
      <p className="drop-overlay__label">Drop to add photos</p>
    </div>
  )
}
