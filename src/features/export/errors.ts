/**
 * Split out of encoder.ts (and imported statically by ExportButton) so the
 * "can't export" message is available even when the dynamic import of
 * encoder.ts itself fails — e.g. a stale tab after a new deploy replaced its
 * hashed chunk. No Mediabunny import here, so this stays cheap to import eagerly.
 */
export class ExportUnsupportedError extends Error {
  override readonly name = 'ExportUnsupportedError'
}

export const UNSUPPORTED_MESSAGE = "Your browser can't export video. Try Chrome or Edge."
