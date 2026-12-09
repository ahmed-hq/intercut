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

/**
 * Recover the single `{ from, to }` move that turns `previous` into `next`,
 * as produced by Motion's `Reorder.Group.onReorder` (which hands back the
 * whole reordered array rather than an index pair). Comparison is by
 * reference, since `Reorder.Group`'s values are the same objects reordered,
 * not copies.
 *
 * Returns `null` if the lengths differ, there's no change, or the diff
 * can't be explained by moving a single element (e.g. a full reversal).
 */
export function diffReorder<T>(previous: readonly T[], next: readonly T[]): { from: number; to: number } | null {
  if (previous.length !== next.length) return null

  let l = 0
  while (l < previous.length && previous[l] === next[l]) l++
  if (l === previous.length) return null // no change

  let r = previous.length - 1
  while (r >= 0 && previous[r] === next[r]) r--

  // For an adjacent swap both branches can hold at once (the two elements
  // simply trade places) and either move produces the same result; check
  // the "from r to l" branch first so that case resolves to moving the
  // later element backward, matching the convention used elsewhere here.
  let move: { from: number; to: number }
  if (previous[r] === next[l]) {
    move = { from: r, to: l }
  } else if (next[r] === previous[l]) {
    move = { from: l, to: r }
  } else {
    return null
  }

  const result = reorder(previous, move.from, move.to)
  if (result.length !== next.length || result.some((item, i) => item !== next[i])) return null

  return move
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
