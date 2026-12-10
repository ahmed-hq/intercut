import { describe, expect, it } from 'vitest'
import { HISTORY_LIMIT, canRedo, canUndo, createHistory, record, redo, undo } from './history.ts'

describe('history', () => {
  it('starts with an empty past and future', () => {
    const h = createHistory(0)
    expect(h).toEqual({ past: [], present: 0, future: [] })
    expect(canUndo(h)).toBe(false)
    expect(canRedo(h)).toBe(false)
  })

  it('record pushes the old present onto past and clears future', () => {
    let h = createHistory(0)
    h = record(h, 1)
    expect(h).toEqual({ past: [0], present: 1, future: [] })
    h = record(h, 2)
    expect(h).toEqual({ past: [0, 1], present: 2, future: [] })
  })

  it('record drops a stale future when it starts a fresh branch', () => {
    let h = createHistory(0)
    h = record(h, 1)
    h = undo(h) // present: 0, future: [1]
    h = record(h, 5) // branching off 0, 1 is abandoned
    expect(h).toEqual({ past: [0], present: 5, future: [] })
  })

  it('undo and redo round-trip', () => {
    let h = createHistory(0)
    h = record(h, 1)
    h = record(h, 2)
    h = undo(h)
    expect(h.present).toBe(1)
    h = undo(h)
    expect(h.present).toBe(0)
    expect(canUndo(h)).toBe(false)
    h = redo(h)
    expect(h.present).toBe(1)
    h = redo(h)
    expect(h.present).toBe(2)
    expect(canRedo(h)).toBe(false)
  })

  it('undo on an empty past is a no-op, same reference', () => {
    const h = createHistory(0)
    expect(undo(h)).toBe(h)
  })

  it('redo on an empty future is a no-op, same reference', () => {
    const h = createHistory(0)
    expect(redo(h)).toBe(h)
  })

  it('caps past at HISTORY_LIMIT, dropping the oldest first', () => {
    let h = createHistory(0)
    for (let i = 1; i <= HISTORY_LIMIT + 10; i++) h = record(h, i)
    expect(h.past.length).toBe(HISTORY_LIMIT)
    expect(h.past[0]).toBe(10) // 0..9 fell off; 10 is the oldest kept
    expect(h.present).toBe(HISTORY_LIMIT + 10)
  })

  it('coalesce folds a run of updates into the step the first call opened', () => {
    let h = createHistory(0)
    h = record(h, 1) // start of a "drag" — a real step
    h = record(h, 2, true) // every subsequent tick coalesces
    h = record(h, 3, true)
    h = record(h, 4, true)
    expect(h).toEqual({ past: [0], present: 4, future: [] })
    h = undo(h)
    expect(h.present).toBe(0) // one undo skips straight past the whole drag
  })

  it('coalesce never touches past or future, even across several calls', () => {
    let h = createHistory(0)
    h = record(h, 1)
    h = record(h, 2)
    h = undo(h) // past: [0], present: 1, future: [2]
    const beforeCoalesce = h
    h = record(h, 1.5, true)
    expect(h.past).toBe(beforeCoalesce.past)
    expect(h.future).toBe(beforeCoalesce.future)
    expect(h.present).toBe(1.5)
  })
})
