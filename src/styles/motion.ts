export const springs = {
  snappy: { type: 'spring', stiffness: 500, damping: 30, mass: 0.5 },
  smooth: { type: 'spring', stiffness: 300, damping: 30, mass: 0.6 },
  gentle: { type: 'spring', stiffness: 400, damping: 40, mass: 0.4 },
  press: { type: 'spring', stiffness: 600, damping: 35, mass: 0.3 },
} as const
export const durations = { fast: 0.12, base: 0.2 } as const
export const ease = [0.2, 0, 0, 1] as const
export const STAGGER_STEP = 0.02
export const STAGGER_CAP = 0.3
export const pressTap = { scale: 0.97 } as const

export function staggerDelay(index: number): number {
  return Math.min(index * STAGGER_STEP, STAGGER_CAP)
}
