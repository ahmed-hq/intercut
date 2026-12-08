import { describe, expect, it } from 'vitest'
import { reorder } from './reorder.ts'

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
