import { describe, expect, it } from 'vitest'
import { durations, springs, staggerDelay, STAGGER_CAP } from './motion.ts'

describe('motion tokens', () => {
  it('keeps every spring except snappy critically or over damped (no bounce)', () => {
    for (const [name, spring] of Object.entries(springs)) {
      if (name === 'snappy') continue
      const critical = 2 * Math.sqrt(spring.stiffness * spring.mass)
      expect(spring.damping).toBeGreaterThanOrEqual(critical)
    }
  })

  it('leaves snappy slightly underdamped — the one allowed overshoot', () => {
    const { stiffness, damping, mass } = springs.snappy
    const critical = 2 * Math.sqrt(stiffness * mass)
    expect(damping).toBeLessThan(critical)
  })

  it('keeps every tween duration under 400ms', () => {
    expect(durations.fast).toBeLessThanOrEqual(0.4)
    expect(durations.base).toBeLessThanOrEqual(0.4)
  })

  it('caps the stagger so a large import does not take seconds', () => {
    expect(staggerDelay(0)).toBe(0)
    expect(staggerDelay(1000)).toBe(STAGGER_CAP)
  })
})
