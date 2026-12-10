import { describe, expect, it } from 'vitest'
import { PERSISTENCE_VERSION, fromPersisted, toPersisted } from './persistence.ts'

const fakeFile = (name: string) => new File([new Blob(['x'])], name, { type: 'image/jpeg' })

describe('persistence mapping', () => {
  it('drops url and thumb, keeps everything persistable', () => {
    const file = fakeFile('a.jpg')
    const record = toPersisted({
      slides: [
        { id: '1', file, override: 2, url: 'blob:1', thumb: 'blob:thumb-1' } as never,
        { id: '2', file: fakeFile('b.jpg'), url: 'blob:2' } as never,
      ],
      name: 'My video',
      defaultDuration: 0.6,
      ratio: '16:9',
      fit: 'fit',
    })

    expect(record.version).toBe(PERSISTENCE_VERSION)
    expect(record.name).toBe('My video')
    expect(record.defaultDuration).toBe(0.6)
    expect(record.ratio).toBe('16:9')
    expect(record.fit).toBe('fit')
    expect(record.slides).toHaveLength(2)
    expect(record.slides[0]).toEqual({ id: '1', file, override: 2 })
    expect(record.slides[1]?.id).toBe('2')
    expect(record.slides[1]?.override).toBeUndefined()
    expect(record.slides[1]?.file).toBeInstanceOf(File)
    expect('url' in record.slides[0]!).toBe(false)
    expect('thumb' in record.slides[0]!).toBe(false)
  })

  it('round-trips through toPersisted/fromPersisted', () => {
    const file = fakeFile('a.jpg')
    const record = toPersisted({
      slides: [{ id: '1', file, override: undefined }],
      name: '',
      defaultDuration: 0.6,
      ratio: '4:3',
      fit: 'fill',
    })
    const restored = fromPersisted(record)
    expect(restored).toEqual({
      slides: [{ id: '1', file, override: undefined }],
      name: '',
      defaultDuration: 0.6,
      ratio: '4:3',
      fit: 'fill',
    })
    // The same File instance survives the round trip (IndexedDB structured-clones
    // the Blob; this just confirms the mapping doesn't re-wrap or lose it).
    expect(restored.slides[0]!.file).toBe(file)
  })

  it('preserves an empty slide list', () => {
    const record = toPersisted({ slides: [], name: 'Empty', defaultDuration: 0.6, ratio: '9:16', fit: 'fill' })
    expect(fromPersisted(record).slides).toEqual([])
  })
})
