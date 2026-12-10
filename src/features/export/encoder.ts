/**
 * Browser-only MP4 encoder: WebCodecs (via Mediabunny) H.264, muxed with
 * Mediabunny. Dynamic-imported from ExportButton only when Export is
 * clicked, so Mediabunny never reaches the initial bundle.
 */

import { BACKDROP_OVERLAY_OPACITY, BACKDROP_OVERSCALE, backdropDownscaleFactor, backdropFilter } from '../../lib/backdrop.ts'
import { EXPORT_FPS } from '../../lib/duration.ts'
import { frameRects, type Size } from '../../lib/frame.ts'
import { planExportFrames } from '../../lib/exportPlan.ts'
import { frameSize, type Fit, type Ratio } from '../../lib/ratio.ts'
import { limitDecode } from '../../lib/decodeLimit.ts'
import type { Slide } from '../../app/store.ts'
import { ExportUnsupportedError, UNSUPPORTED_MESSAGE } from './errors.ts'

export { ExportUnsupportedError }

export interface EncodeParams {
  readonly slides: readonly Pick<Slide, 'file' | 'override'>[]
  readonly defaultDuration: number
  readonly ratio: Ratio
  readonly fit: Fit
}

type Canvas2D = OffscreenCanvasRenderingContext2D

/** ~0.1 bits per pixel per frame — a reasonable H.264 bitrate for a photo slideshow. */
function bitrateFor(size: { width: number; height: number }): number {
  return Math.round(size.width * size.height * EXPORT_FPS * 0.1)
}

/**
 * Fit's blurred backdrop, matching the Player preview (see
 * src/lib/backdrop.ts): the same image, cover-cropped to fill the frame,
 * blurred and darkened, drawn *before* the contained image on top.
 *
 * Canvas 2D `filter` is supported in Chromium and Safari 18+; where it
 * isn't, falls back to a cheap downscale-then-upscale blur plus a flat
 * darkening overlay, which looks close enough at video bitrates.
 */
function drawBackdrop(ctx: Canvas2D, bitmap: ImageBitmap, size: Size, canvasFilterSupported: boolean): void {
  const shortEdge = Math.min(size.width, size.height)
  const scaled: Size = { width: size.width * BACKDROP_OVERSCALE, height: size.height * BACKDROP_OVERSCALE }
  const { source, dest } = frameRects(bitmap, scaled, 'fill')
  const offsetX = (size.width - scaled.width) / 2
  const offsetY = (size.height - scaled.height) / 2
  const destX = dest.x + offsetX
  const destY = dest.y + offsetY

  if (canvasFilterSupported) {
    ctx.filter = backdropFilter(shortEdge)
    ctx.drawImage(bitmap, source.x, source.y, source.width, source.height, destX, destY, dest.width, dest.height)
    ctx.filter = 'none'
    return
  }

  const factor = backdropDownscaleFactor(shortEdge)
  const smallWidth = Math.max(1, Math.round(dest.width / factor))
  const smallHeight = Math.max(1, Math.round(dest.height / factor))
  const small = new OffscreenCanvas(smallWidth, smallHeight)
  const smallCtx = small.getContext('2d')
  if (!smallCtx) return
  smallCtx.drawImage(bitmap, source.x, source.y, source.width, source.height, 0, 0, smallWidth, smallHeight)
  ctx.drawImage(small, 0, 0, smallWidth, smallHeight, destX, destY, dest.width, dest.height)
  ctx.fillStyle = `rgba(0, 0, 0, ${BACKDROP_OVERLAY_OPACITY})`
  ctx.fillRect(0, 0, size.width, size.height)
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
  const canvasFilterSupported = 'filter' in ctx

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
    if (params.fit === 'fit') drawBackdrop(ctx, bitmap!, size, canvasFilterSupported)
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
