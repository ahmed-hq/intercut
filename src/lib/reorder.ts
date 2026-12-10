/** Move the item at `from` to `to`, returning a new array. Out-of-range is a no-op. */
export function reorder<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to) return [...items]
  if (from < 0 || from >= items.length) return [...items]
  if (to < 0 || to >= items.length) return [...items]
  const next = [...items]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved as T)
  return next
}

/** The geometry `targetIndex` needs to know about each item: where it sits. */
export interface ReorderBox {
  readonly x: number
  readonly width: number
}

/**
 * While dragging the item currently at `from`, figure out which slot it
 * should occupy given the pointer's current position (`pointerX`, in the
 * same coordinate space as `boxes`).
 *
 * Clips are different widths, so "has the pointer crossed into the next
 * slot" can't be a fixed step — it's "how many of the *other* items now
 * have their midpoint to the left of the pointer." That count is exactly
 * the index the dragged item belongs at once it's removed from its old slot
 * and reinserted: every other item that should land before it is counted
 * once, in order.
 */
export function targetIndex(
  boxes: readonly ReorderBox[],
  from: number,
  pointerX: number,
): number {
  if (boxes.length === 0) return 0
  let index = 0
  for (let i = 0; i < boxes.length; i++) {
    if (i === from) continue
    const box = boxes[i]!
    const mid = box.x + box.width / 2
    if (pointerX > mid) index++
  }
  return Math.min(Math.max(0, index), boxes.length - 1)
}

/**
 * Each id in `next` that wasn't in `previous`, mapped to its position among
 * just those newcomers. Entrance staggers key off this, not the absolute
 * index, so appending one photo to a long track enters at once instead of
 * waiting out the delay a from-scratch import would give its last clip.
 */
export function newcomerOrder(
  previous: readonly string[],
  next: readonly string[],
): Map<string, number> {
  const before = new Set(previous)
  const order = new Map<string, number>()
  for (const id of next) if (!before.has(id)) order.set(id, order.size)
  return order
}
