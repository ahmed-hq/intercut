import { describe, expect, it, vi, afterEach } from 'vitest'
import { classifyFiles } from './classifyFiles.ts'

const fakeFile = (name: string, type: string) => ({ name, type }) as unknown as File

afterEach(() => vi.unstubAllGlobals())

describe('classifyFiles', () => {
  it('accepts jpeg, png and webp without decoding', async () => {
    const files = [fakeFile('a.jpg', 'image/jpeg'), fakeFile('b.png', 'image/png'), fakeFile('c.webp', 'image/webp')]
    const result = await classifyFiles(files)
    expect(result.accepted).toEqual(files)
    expect(result.skippedCount).toBe(0)
  })

  it('accepts heic only when createImageBitmap succeeds, and preserves drop order', async () => {
    vi.stubGlobal('createImageBitmap', (file: { name: string }) =>
      file.name === 'good.heic'
        ? Promise.resolve({ close: () => {} })
        : Promise.reject(new Error('cannot decode')),
    )
    const files = [
      fakeFile('a.jpg', 'image/jpeg'),
      fakeFile('good.heic', 'image/heic'),
      fakeFile('bad.heic', 'image/heic'),
      fakeFile('b.png', 'image/png'),
    ]
    const result = await classifyFiles(files)
    expect(result.accepted.map((f) => f.name)).toEqual(['a.jpg', 'good.heic', 'b.png'])
    expect(result.skippedCount).toBe(1)
  })

  it('skips anything outside the accepted/decode-checked sets', async () => {
    const files = [fakeFile('a.gif', 'image/gif'), fakeFile('a.pdf', 'application/pdf')]
    const result = await classifyFiles(files)
    expect(result.accepted).toEqual([])
    expect(result.skippedCount).toBe(2)
  })
})
