import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { frame } from 'motion/react'
import { useProject } from '../../app/store.ts'
import { CLIP_GAP, timeToX, toLiveX, type ClipBox, type LiveBox } from '../../lib/track.ts'

/**
 * Keeps the ruler, trim handles and playhead on the clips' *live* edges.
 *
 * The overlay's resting positions come from layoutClips (the settled layout),
 * but clip widths spring toward that layout over a few hundred ms. Without
 * this, labels and handles would jump to where the cuts will be while the
 * clips are still on their way. So every overlay element carries its resting
 * x in `data-x`, and `place` re-maps it through toLiveX against each clip's
 * width as currently drawn.
 *
 * `place` runs after every Track render (before paint), and on Motion's
 * postRender step whenever a clip's width motion value moves — after Motion
 * has written that frame's widths, so the overlay lands in the same frame.
 * Widths are read from each clip's inline style rather than measured, so
 * this never forces a layout. Exiting clips are still in the row and still
 * take up space, so they're walked too; only `ids` get a live box.
 *
 * The playhead is written the same way (directly, so it lands in the same
 * frame as the clips), fed from a vanilla store subscription so playback
 * never re-renders Track.
 */
export function useLiveOverlay(
  innerRef: RefObject<HTMLDivElement | null>,
  ids: readonly string[],
  boxes: readonly ClipBox[],
  total: number,
  pxPerSecond: number,
) {
  const playheadRef = useRef<HTMLSpanElement>(null)
  const idsRef = useRef(ids)
  const boxesRef = useRef(boxes)
  const totalRef = useRef(total)
  const pxPerSecondRef = useRef(pxPerSecond)
  const liveRef = useRef<ReadonlyArray<LiveBox | undefined>>([])

  const placePlayhead = useCallback(() => {
    const playhead = playheadRef.current
    if (!playhead) return
    const rest = boxesRef.current
    const time = Math.min(useProject.getState().time, totalRef.current)
    playhead.style.left = `${toLiveX(rest, liveRef.current, timeToX(rest, time, pxPerSecondRef.current))}px`
  }, [])

  const place = useCallback(() => {
    const inner = innerRef.current
    if (!inner) return
    const byId = new Map<string, LiveBox>()
    let x = 0
    for (const el of inner.querySelectorAll<HTMLElement>('[data-clip-id]')) {
      const width = parseFloat(el.style.width) || 0
      byId.set(el.dataset.clipId!, { x, width })
      x += width + CLIP_GAP
    }
    const live = idsRef.current.map((id) => byId.get(id))
    liveRef.current = live
    for (const el of inner.querySelectorAll<HTMLElement>('[data-x]')) {
      el.style.left = `${toLiveX(boxesRef.current, live, Number(el.dataset.x))}px`
    }
    placePlayhead()
  }, [innerRef, placePlayhead])

  /** Re-place on the next postRender; repeat calls within a frame collapse into one. */
  const schedulePlace = useCallback(() => {
    frame.postRender(place)
  }, [place])

  useLayoutEffect(() => {
    idsRef.current = ids
    boxesRef.current = boxes
    totalRef.current = total
    pxPerSecondRef.current = pxPerSecond
    place()
  })

  useEffect(
    () =>
      useProject.subscribe((state, prevState) => {
        if (state.time !== prevState.time) placePlayhead()
      }),
    [placePlayhead],
  )

  return { playheadRef, schedulePlace }
}
