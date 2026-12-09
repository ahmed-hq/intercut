/** Orchestrates classifying, adding and reporting skips for a batch of files. */

import { classifyFiles } from './classifyFiles.ts'

export async function importFiles(
  files: readonly File[],
  add: (files: readonly File[]) => void,
  notify: (message: string) => void,
): Promise<void> {
  if (files.length === 0) return
  const { accepted, skippedCount } = await classifyFiles(files)
  if (accepted.length > 0) add(accepted)
  if (skippedCount > 0) notify(`${skippedCount} file${skippedCount === 1 ? '' : 's'} skipped`)
}
