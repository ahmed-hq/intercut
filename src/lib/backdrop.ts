/**
 * Shared math for the Fit-mode backdrop: behind the contained photo, a
 * cover-cropped copy of the *same* photo, blurred, darkened and scaled up a
 * touch so its blurred edges never show inside the frame — the
 * Instagram/CapCut look, instead of solid letterbox bars.
 *
 * Used by both `Player` (CSS `filter`) and the export `encoder` (canvas
 * `filter`, or the downscale-then-upscale fallback where canvas filters
 * aren't supported), so the preview and the exported MP4 agree. Pure
 * numbers only — no DOM, no canvas — so both callers stay in lockstep and
 * this stays unit-testable.
 */

/** Blur radius as a fraction of the box's short edge — ~50px at a 1080 short edge. */
const BLUR_FRACTION = 50 / 1080

/** How much darker the backdrop is than the source photo (0–1, fraction black). */
export const BACKDROP_OVERLAY_OPACITY = 0.25

/** How much the backdrop is scaled up so its blurred edges stay outside the frame. */
export const BACKDROP_OVERSCALE = 1.1

/** Blur radius in px for a box whose short edge is `shortEdge` px. */
export function backdropBlurPx(shortEdge: number): number {
  return shortEdge * BLUR_FRACTION
}

/** The CSS/canvas `filter` string for the backdrop: blur + darken in one pass. */
export function backdropFilter(shortEdge: number): string {
  const blur = backdropBlurPx(shortEdge)
  const brightness = 1 - BACKDROP_OVERLAY_OPACITY
  return `blur(${blur}px) brightness(${brightness})`
}

/**
 * Downscale factor for the cheap blur fallback (shrink, then draw back up —
 * the GPU's bilinear upscale does the blurring). Scales with the blur
 * radius so a bigger frame still reads as "blurred" by the same amount.
 */
export function backdropDownscaleFactor(shortEdge: number): number {
  return Math.max(1, backdropBlurPx(shortEdge) / 3)
}
