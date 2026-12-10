import { describe, expect, it } from 'vitest'
import { newcomerOrder, reorder, targetIndex } from './reorder.ts'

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

describe('targetIndex', () => {
  // Four equal-width (100px) boxes at x = 0, 100, 200, 300.
  const even = [
    { x: 0, width: 100 },
    { x: 100, width: 100 },
    { x: 200, width: 100 },
    { x: 300, width: 100 },
  ]

  it('stays put when the pointer is still over its own slot', () => {
    expect(targetIndex(even, 1, 150)).toBe(1)
  })

  it('moves forward once the pointer passes a later neighbor\'s midpoint', () => {
    // Dragging box 0; box 1's midpoint is 150, box 2's is 250.
    expect(targetIndex(even, 0, 10)).toBe(0)
    expect(targetIndex(even, 0, 160)).toBe(1)
    expect(targetIndex(even, 0, 260)).toBe(2)
    expect(targetIndex(even, 0, 999)).toBe(3)
  })

  it('moves backward once the pointer passes an earlier neighbor\'s midpoint', () => {
    // Dragging box 3; box 2's midpoint is 250, box 1's is 150.
    expect(targetIndex(even, 3, 340)).toBe(3)
    expect(targetIndex(even, 3, 240)).toBe(2)
    expect(targetIndex(even, 3, 140)).toBe(1)
    expect(targetIndex(even, 3, -999)).toBe(0)
  })

  it('accounts for neighbors of different widths, not a fixed step', () => {
    // Widths 50, 100, 200, 80 at x = 0, 50, 150, 350 (mids: 25, 100, 250, 390).
    const uneven = [
      { x: 0, width: 50 },
      { x: 50, width: 100 },
      { x: 150, width: 200 },
      { x: 350, width: 80 },
    ]
    // Dragging box 2 (the 200px-wide one) toward the very start.
    expect(targetIndex(uneven, 2, 10)).toBe(0)
    // Past box 0's midpoint (25) and box 1's (100), but short of box 3's (390).
    expect(targetIndex(uneven, 2, 120)).toBe(2)
    // Past every other midpoint.
    expect(targetIndex(uneven, 2, 500)).toBe(3)
  })

  it('clamps to a valid index for an out-of-range pointer', () => {
    expect(targetIndex(even, 1, -1000)).toBe(0)
    expect(targetIndex(even, 1, 1000)).toBe(3)
  })

  it('returns 0 for an empty layout', () => {
    expect(targetIndex([], 0, 42)).toBe(0)
  })

  it('is a no-op on a single-item layout', () => {
    expect(targetIndex([{ x: 0, width: 100 }], 0, 500)).toBe(0)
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
