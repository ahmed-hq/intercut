/**
 * A generic undo/redo stack.
 *
 * Pure and framework-free: `History<T>` just holds three arrays of whatever
 * snapshot type the caller hands it. The store wires this up to the project
 * fields it wants undoable (see `ProjectSnapshot` in `src/app/store.ts`);
 * nothing here knows about slides, Zustand, or React.
 *
 * Every change is one call to `record`. Most calls start a new step: the
 * current `present` moves onto `past`, and `future` (the redo stack) is
 * cleared, since branching off an old state abandons whatever was ahead of
 * it. A continuous gesture — dragging a trim handle, dragging the "Each
 * image" slider — would otherwise push one step per pointermove tick, so
 * `record` also takes a `coalesce` flag: pass it for every call in the
 * gesture after the first, and they all fold into the single step the first
 * call opened. The caller decides when a gesture starts and ends; this
 * module just honors the flag.
 */

export interface History<T> {
  readonly past: readonly T[]
  readonly present: T
  readonly future: readonly T[]
}

/** How many steps back `past` keeps. Older steps fall off silently. */
export const HISTORY_LIMIT = 50

export function createHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] }
}

/**
 * Move to `next`. With `coalesce: false` (the default) this is a new undo
 * step: `present` is pushed onto `past` (capped at `HISTORY_LIMIT`, oldest
 * dropped first) and `future` is cleared. With `coalesce: true`, `next`
 * simply replaces `present` — `past` and `future` are untouched, so the
 * whole run of coalesced calls still undoes in one step, back to whatever
 * was `present` before the first of them.
 */
export function record<T>(history: History<T>, next: T, coalesce = false): History<T> {
  if (coalesce) return { past: history.past, present: next, future: history.future }
  const past = [...history.past, history.present].slice(-HISTORY_LIMIT)
  return { past, present: next, future: [] }
}

/** Step back one undo step. A no-op (same reference) when `past` is empty. */
export function undo<T>(history: History<T>): History<T> {
  if (history.past.length === 0) return history
  const present = history.past[history.past.length - 1]!
  const past = history.past.slice(0, -1)
  return { past, present, future: [history.present, ...history.future] }
}

/** Step forward one redo step. A no-op (same reference) when `future` is empty. */
export function redo<T>(history: History<T>): History<T> {
  if (history.future.length === 0) return history
  const present = history.future[0]!
  const future = history.future.slice(1)
  return { past: [...history.past, history.present], present, future }
}

export function canUndo<T>(history: History<T>): boolean {
  return history.past.length > 0
}

export function canRedo<T>(history: History<T>): boolean {
  return history.future.length > 0
}
