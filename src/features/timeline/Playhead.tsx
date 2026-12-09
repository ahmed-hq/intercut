import { useEffect, useLayoutEffect, useRef } from 'react'
import { m, useMotionValue } from 'motion/react'
import { useProject } from '../../app/store.ts'
import { timeToX, type ClipBox } from '../../lib/track.ts'

/**
 * The playhead's x position is driven by a Motion value fed from a direct
 * vanilla-store subscription, not a `useProject((state) => state.time)`
 * selector — so playback (time ticking ~60fps via rAF) never re-renders
 * `Track` or any clip beneath it. `boxesRef`/`totalRef` keep the latest
 * layout available to the subscription's closure without re-subscribing;
 * they're refreshed in a layout effect (every render, no deps) rather than
 * during render itself, since mutating a ref mid-render is unsafe.
 */
export function Playhead({ boxes, total }: { boxes: ClipBox[]; total: number }) {
  const x = useMotionValue(0)
  const boxesRef = useRef(boxes)
  const totalRef = useRef(total)

  useLayoutEffect(() => {
    boxesRef.current = boxes
    totalRef.current = total
  })

  useEffect(() => {
    x.set(timeToX(boxes, Math.min(useProject.getState().time, total)))
  }, [boxes, total, x])

  useEffect(
    () =>
      useProject.subscribe((state, prevState) => {
        if (state.time === prevState.time) return
        x.set(timeToX(boxesRef.current, Math.min(state.time, totalRef.current)))
      }),
    [x],
  )

  return (
    <m.span className="track__playhead" style={{ left: x }} aria-hidden="true">
      <span className="track__knob" />
    </m.span>
  )
}
