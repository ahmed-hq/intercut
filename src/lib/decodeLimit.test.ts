import { describe, expect, it } from 'vitest'
import { limitDecode } from './decodeLimit.ts'

describe('limitDecode', () => {
  it('never runs more than the concurrency limit at once', async () => {
    let active = 0
    let maxActive = 0
    const task = () => {
      active++
      maxActive = Math.max(maxActive, active)
      return new Promise<void>((resolve) => {
        setTimeout(() => {
          active--
          resolve()
        }, 10)
      })
    }
    await Promise.all(Array.from({ length: 10 }, () => limitDecode(task)))
    expect(maxActive).toBeLessThanOrEqual(4)
  })

  it('resolves every call with its own result, not another call s', async () => {
    const results = await Promise.all([1, 2, 3].map((n) => limitDecode(() => Promise.resolve(n * 10))))
    expect(results).toEqual([10, 20, 30])
  })

  it('rejects with the task s own error without blocking the queue', async () => {
    const good = limitDecode(() => Promise.resolve('ok'))
    const bad = limitDecode(() => Promise.reject(new Error('decode failed')))
    await expect(bad).rejects.toThrow('decode failed')
    await expect(good).resolves.toBe('ok')
  })

  it('does not leak a concurrency slot when a task throws synchronously instead of rejecting', async () => {
    const throwing: () => Promise<never> = () => {
      throw new Error('boom')
    }
    await Promise.allSettled([limitDecode(throwing), limitDecode(throwing), limitDecode(throwing), limitDecode(throwing)])
    let ran = false
    await limitDecode(() => {
      ran = true
      return Promise.resolve()
    })
    expect(ran).toBe(true)
  })
})
