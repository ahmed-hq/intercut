import type { PointerEvent as ReactPointerEvent, Ref } from 'react'

export interface PlayheadProps {
  ref: Ref<HTMLSpanElement>
  /** True while the user is dragging the knob, the line, or the ruler. */
  scrubbing: boolean
  /** `0:00.9`-style label shown in the chip above the knob while scrubbing. */
  label: string
  onPointerDown: (event: ReactPointerEvent<HTMLSpanElement>) => void
  onPointerMove: (event: ReactPointerEvent<HTMLSpanElement>) => void
  onPointerUp: (event: ReactPointerEvent<HTMLSpanElement>) => void
}

/**
 * The playhead line and knob. Track's useLiveOverlay positions the wrapper
 * by writing `left` directly, fed from a vanilla-store subscription (not a
 * `useProject((state) => state.time)` selector) — so playback, with time
 * ticking ~60fps via rAF, never re-renders Track or any clip beneath it.
 *
 * The wrapper itself stays `pointer-events: none` for that same reason (it
 * must never gate a click on the elements behind it), but the two hit zones
 * below opt back in: a generous knob target and a thin strip the whole
 * height of the line, so grabbing the playhead is forgiving.
 */
export function Playhead({ ref, scrubbing, label, onPointerDown, onPointerMove, onPointerUp }: PlayheadProps) {
  return (
    <span className="track__playhead" data-dragging={scrubbing ? '' : undefined} ref={ref}>
      <span
        className="track__playhead-grab"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      <span className="track__knob" />
      <span
        className="track__knob-hit"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      {scrubbing ? <span className="track__scrub-chip tabular">{label}</span> : null}
    </span>
  )
}
