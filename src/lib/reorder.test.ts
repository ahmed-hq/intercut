import { describe, expect, it } from 'vitest'
import { diffReorder, newcomerOrder, reorder } from './reorder.ts'

describe('reorder', () => {
  const items = ['a', 'b', 'c', 'd']

  it('moves an item forward', () => {
    expect(reorder(items, 0, 2)).toEqual(['b', 'c', 'a', 'd'])
  })

  it('moves an item backward', () => {
    expect(reorder(items, 3, 1)).toEqual(['a', 'd', 'b', 'c'])
  })

  it('is a no-op for the same index or out-of-range indices', () => {
    expect(reorder(items, 1, 1)).toEqual(items)
    expect(reorder(items, -1, 2)).toEqual(items)
    expect(reorder(items, 0, 9)).toEqual(items)
  })

  it('does not mutate the input', () => {
    const original = [...items]
    reorder(items, 0, 3)
    expect(items).toEqual(original)
  })
})

describe('diffReorder', () => {
  const items = ['a', 'b', 'c', 'd']

  it('recovers a forward move', () => {
    expect(diffReorder(items, ['b', 'c', 'a', 'd'])).toEqual({ from: 0, to: 2 })
  })

  it('recovers a backward move', () => {
    expect(diffReorder(items, ['a', 'd', 'b', 'c'])).toEqual({ from: 3, to: 1 })
  })

  it('recovers an adjacent swap either direction', () => {
    expect(diffReorder(items, ['b', 'a', 'c', 'd'])).toEqual({ from: 1, to: 0 })
  })

  it('returns null for no change', () => {
    expect(diffReorder(items, items)).toBeNull()
    expect(diffReorder(items, [...items])).toBeNull()
  })

  it('returns null for mismatched lengths', () => {
    expect(diffReorder(items, ['a', 'b', 'c'])).toBeNull()
  })

  it('returns null for a permutation that is not a single move', () => {
    expect(diffReorder(items, ['d', 'c', 'b', 'a'])).toBeNull()
  })

  it('converges to the right order across a sequence of live drag updates', () => {
    // Simulates Reorder.Group firing onReorder repeatedly during one drag,
    // each call a fresh intermediate array (as Motion's live reordering does).
    let current = items
    for (const next of [
      ['b', 'a', 'c', 'd'],
      ['b', 'c', 'a', 'd'],
      ['b', 'c', 'd', 'a'],
    ]) {
      const move = diffReorder(current, next)
      expect(move).not.toBeNull()
      current = reorder(current, move!.from, move!.to)
    }
    expect(current).toEqual(['b', 'c', 'd', 'a'])
  })

  it('handles empty and single-item arrays without crashing', () => {
    expect(diffReorder([], [])).toBeNull()
    expect(diffReorder(['a'], ['a'])).toBeNull()
  })
})

describe('newcomerOrder', () => {
  it('numbers only the ids that just appeared, from zero', () => {
    const before = Array.from({ length: 20 }, (_, i) => `c${i}`)
    expect([...newcomerOrder(before, [...before, 'n0'])]).toEqual([['n0', 0]])
    expect([...newcomerOrder(before, [...before, 'n0', 'n1'])]).toEqual([
      ['n0', 0],
      ['n1', 1],
    ])
  })

  it('treats every clip of a first import as new', () => {
    expect([...newcomerOrder([], ['a', 'b', 'c'])]).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
    ])
  })

  it('is empty for a reorder or a removal', () => {
    expect(newcomerOrder(['a', 'b', 'c'], ['c', 'a', 'b']).size).toBe(0)
    expect(newcomerOrder(['a', 'b', 'c'], ['a', 'c']).size).toBe(0)
  })
})
