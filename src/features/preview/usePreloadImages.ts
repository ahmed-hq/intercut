import { useEffect, useRef } from 'react'
import { useProject } from '../../app/store.ts'

/**
 * Decodes every slide's image as soon as it's added, off the render path, so
 * a hard cut to a clip the player hasn't shown yet doesn't flash.
 */
export function usePreloadImages(): void {
  // `slides` is a stable array reference between edits (store.ts only
  // creates a new one on add/remove/reorder), so this effect doesn't re-run
  // every frame while the playback clock updates `time`.
  const slides = useProject((state) => state.slides)
  const decoded = useRef(new Set<string>())

  useEffect(() => {
    for (const slide of slides) {
      if (decoded.current.has(slide.url)) continue
      decoded.current.add(slide.url)
      const image = new Image()
      image.src = slide.url
      image.decode().catch(() => {})
    }
  }, [slides])
}
