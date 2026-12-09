import { useEffect, useRef } from 'react'
import { useProject } from '../../app/store.ts'

/**
 * A backgrounded tab pauses requestAnimationFrame, so the gap between two
 * ticks can be seconds or minutes once it's foregrounded again. Capping it
 * keeps that single tick looking like ordinary playback instead of a jump to
 * an arbitrary point in the loop.
 */
const MAX_STEP_SECONDS = 0.25

/**
 * Drives the playhead while playing: a requestAnimationFrame loop that
 * converts elapsed wall-clock time into calls to `advance`. `advance` itself
 * owns the looping and empty-timeline guards.
 */
export function usePlaybackClock(): void {
  const playing = useProject((state) => state.playing)
  const hasSlides = useProject((state) => state.slides.length > 0)
  const advance = useProject((state) => state.advance)
  const lastRef = useRef<number | null>(null)

  useEffect(() => {
    if (!playing || !hasSlides) {
      lastRef.current = null
      return
    }
    let frame: number
    const tick = (now: number) => {
      if (lastRef.current !== null) {
        advance(Math.min((now - lastRef.current) / 1000, MAX_STEP_SECONDS))
      }
      lastRef.current = now
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, hasSlides, advance])
}
