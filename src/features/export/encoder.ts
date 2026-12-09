/**
 * Browser-only MP4 encoder: WebCodecs (via Mediabunny) H.264, muxed with
 * Mediabunny. Dynamic-imported from ExportButton only when Export is
 * clicked, so Mediabunny never reaches the initial bundle.
 */

import { EXPORT_FPS } from '../../lib/duration.ts'
import { frameRects } from '../../lib/frame.ts'
import { planExportFrames } from '../../lib/exportPlan.ts'
import { frameSize, type Fit, type Ratio } from '../../lib/ratio.ts'
import { limitDecode } from '../../lib/decodeLimit.ts'
import type { Slide } from '../../app/store.ts'

export class ExportUnsupportedError extends Error {}

const UNSUPPORTED_MESSAGE = "Your browser can't export video. Try Chrome or Edge."

export interface EncodeParams {
  readonly slides: readonly Pick<Slide, 'file' | 'override'>[]
  readonly defaultDuration: number
  readonly ratio: Ratio
  readonly fit: Fit
}

/** ~0.1 bits per pixel per frame — a reasonable H.264 bitrate for a photo slideshow. */
function bitrateFor(size: { width: number; height: number }): number {
  return Math.round(size.width * size.height * EXPORT_FPS * 0.1)
}

export async function encodeSlideshow(
  params: EncodeParams,
  onProgress: (fraction: number) => void,
): Promise<Blob> {
  const size = frameSize(params.ratio)
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, canEncodeVideo } = await import(
    'mediabunny'
  )

  const bitrate = bitrateFor(size)
  const supported = await canEncodeVideo('avc', {
    width: size.width,
    height: size.height,
    bitrate,
    frameRate: EXPORT_FPS,
  })
  if (!supported) throw new ExportUnsupportedError(UNSUPPORTED_MESSAGE)

  const frames = planExportFrames(params.slides, params.defaultDuration)
  const canvas = new OffscreenCanvas(size.width, size.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new ExportUnsupportedError(UNSUPPORTED_MESSAGE)

  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() })
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate })
  output.addVideoTrack(source, { frameRate: EXPORT_FPS })
  await output.start()

  let bitmap: ImageBitmap | null = null
  let currentSlideIndex = -1
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i]!
    if (frame.slideIndex !== currentSlideIndex) {
      bitmap?.close()
      bitmap = await limitDecode(() => createImageBitmap(params.slides[frame.slideIndex]!.file))
      currentSlideIndex = frame.slideIndex
    }
    const { source: src, dest } = frameRects(bitmap!, size, params.fit)
    ctx.clearRect(0, 0, size.width, size.height)
    ctx.drawImage(bitmap!, src.x, src.y, src.width, src.height, dest.x, dest.y, dest.width, dest.height)
    await source.add(frame.timestamp, 1 / EXPORT_FPS, frame.isClipStart ? { keyFrame: true } : undefined)
    onProgress((i + 1) / frames.length)
  }
  bitmap?.close()

  await output.finalize()
  const buffer = output.target.buffer
  if (!buffer) throw new Error('Export produced no data')
  return new Blob([buffer], { type: 'video/mp4' })
}
