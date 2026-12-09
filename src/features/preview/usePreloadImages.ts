import { useEffect, useRef } from 'react'
import { useProject } from '../../app/store.ts'

/**
 * Decodes every slide's image as soon as it's added, off the render path, so
 * a hard cut to a clip the player hasn't shown yet doesn't flash. The decoded
 * `Image` elements are kept (not just a "seen" flag) because nothing else
 * references them, and a browser is free to drop a decode it has no live
 * reference to.
 */
export function usePreloadImages(): void {
  // `slides` is a new array on every edit (add/remove/reorder/setOverride/
  // clearOverrides), but not on every render, so this effect doesn't re-run
  // every frame while the playback clock updates `time`.
  const slides = useProject((state) => state.slides)
  const decoded = useRef(new Map<string, HTMLImageElement>())

  useEffect(() => {
    const urls = new Set(slides.map((slide) => slide.url))
    for (const url of decoded.current.keys()) {
      if (!urls.has(url)) decoded.current.delete(url)
    }
    for (const slide of slides) {
      if (decoded.current.has(slide.url)) continue
      const image = new Image()
      image.src = slide.url
      image.decode().catch(() => {})
      decoded.current.set(slide.url, image)
    }
  }, [slides])
}
