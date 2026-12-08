/** Stable ids for slides. crypto.randomUUID everywhere we run; counter as a fallback. */

let counter = 0

export function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  counter += 1
  return `slide-${counter}`
}
