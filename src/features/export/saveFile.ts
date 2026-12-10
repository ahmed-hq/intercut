/**
 * Hands the exported MP4 to the viewer.
 *
 * On the website this is a plain `<a download>` click. Inside a Claude
 * artifact the sandboxed frame blocks page-started downloads, so there we go
 * through the artifact runtime's `downloads` capability instead, which shows
 * the viewer a save confirmation. Same bundle, both hosts: the branch is
 * decided at runtime by whether `window.claude` exists.
 */

interface ClaudeDownloads {
  save(request: { filename: string; data: Blob }): Promise<{ status: 'saved' | 'delivered' }>
}

interface ClaudeRuntime {
  use(name: 'downloads'): Promise<ClaudeDownloads | null>
}

/** Thrown when the viewer cancels the artifact's save prompt. Not an error. */
export class SaveDeclinedError extends Error {}

function claudeRuntime(): ClaudeRuntime | undefined {
  const claude = (globalThis as { claude?: Partial<ClaudeRuntime> }).claude
  return typeof claude?.use === 'function' ? (claude as ClaudeRuntime) : undefined
}

// Resolve the namespace early: inside an artifact `use()` can take a moment,
// and we don't want that wait to start only after an export finishes.
const downloadsPromise: Promise<ClaudeDownloads | null> | undefined = claudeRuntime()
  ?.use('downloads')
  .catch(() => null)

/** True when running inside a Claude artifact. */
export const inArtifact = (): boolean => claudeRuntime() !== undefined

export async function saveFile(blob: Blob, filename: string): Promise<void> {
  if (downloadsPromise) {
    const downloads = await downloadsPromise
    if (!downloads) throw new Error('Saving files is not available here.')
    try {
      await downloads.save({ filename, data: blob })
    } catch (err) {
      if ((err as { code?: string }).code === 'declined') throw new SaveDeclinedError()
      throw err
    }
    return
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
