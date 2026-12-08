/** The five export shapes and how a photo fills them. */

export type Ratio = '9:16' | '4:5' | '1:1' | '4:3' | '16:9'
export type Fit = 'fill' | 'fit'

export const RATIOS: readonly Ratio[] = ['9:16', '4:5', '1:1', '4:3', '16:9']

/** width / height for a ratio. */
export function aspect(ratio: Ratio): number {
  const [w, h] = ratio.split(':').map(Number) as [number, number]
  return w / h
}

/**
 * The pixel frame we export at: the short edge is 1080, which gives the
 * standard social sizes (1080×1920, 1080×1350, 1080×1080, 1440×1080,
 * 1920×1080). The format rail's tooltip shows this.
 */
export function frameSize(ratio: Ratio): { width: number; height: number } {
  const a = aspect(ratio)
  const [width, height] = a >= 1 ? [1080 * a, 1080] : [1080, 1080 / a]
  return { width: even(width), height: even(height) }
}

/** `1440 × 1080` — the tooltip's size label. */
export function formatFrameSize(ratio: Ratio): string {
  const { width, height } = frameSize(ratio)
  return `${width} × ${height}`
}

/** Fit a ratio inside a box, preserving shape. Sizes the player on the stage. */
export function fitInside(
  ratio: Ratio,
  box: { width: number; height: number },
): { width: number; height: number } {
  const a = aspect(ratio)
  const byHeight = { width: box.height * a, height: box.height }
  return byHeight.width <= box.width ? byHeight : { width: box.width, height: box.width / a }
}

function even(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2)
}
