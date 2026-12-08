/**
 * Bounds how many image decodes (createImageBitmap) run at once across the
 * whole app. Decoding a dozen 12MP photos in parallel can spike memory and
 * stall the page — the exact problem thumbnailing 100 photos is meant to
 * avoid — so classifyFiles and generateThumbnail both route their decode
 * through this shared queue.
 */

const CONCURRENCY = 4

let active = 0
const queue: (() => void)[] = []

export function limitDecode<T>(task: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const run = () => {
      active++
      // task() is called synchronously, same as calling createImageBitmap
      // directly would be — but caught, so a task that throws
      // synchronously (e.g. createImageBitmap missing entirely) still
      // reaches the finally below instead of leaking a concurrency slot
      // forever.
      let result: Promise<T>
      try {
        result = task()
      } catch (err) {
        result = Promise.reject(err instanceof Error ? err : new Error(String(err)))
      }
      result.then(resolve, reject).finally(() => {
        active--
        queue.shift()?.()
      })
    }
    if (active < CONCURRENCY) run()
    else queue.push(run)
  })
}

/**
 * Test-only: production code never calls this. `add()` fires thumbnail
 * generation without awaiting it, so tests that don't wait for every
 * prior test's decode to settle can otherwise find this module's queue
 * still occupied by another test's in-flight call.
 */
export function __resetDecodeLimitForTests(): void {
  active = 0
  queue.length = 0
}
