import type { Ref } from 'react'

/**
 * The playhead line and knob. Track's useLiveOverlay positions it by writing
 * `left` directly, fed from a vanilla-store subscription (not a
 * `useProject((state) => state.time)` selector) — so playback, with time
 * ticking ~60fps via rAF, never re-renders Track or any clip beneath it.
 */
export function Playhead({ ref }: { ref: Ref<HTMLSpanElement> }) {
  return (
    <span ref={ref} className="track__playhead" aria-hidden="true">
      <span className="track__knob" />
    </span>
  )
}
