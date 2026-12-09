import { describe, expect, it, vi } from 'vitest'
import { importFiles } from './importFiles.ts'

const fakeFile = (name: string) => ({ name, type: 'image/jpeg' }) as unknown as File

describe('importFiles', () => {
  it('adds accepted files in order and does not notify when nothing was skipped', async () => {
    const add = vi.fn()
    const notify = vi.fn()
    const files = [fakeFile('a.jpg'), fakeFile('b.jpg')]
    await importFiles(files, add, notify)
    expect(add).toHaveBeenCalledWith(files)
    expect(notify).not.toHaveBeenCalled()
  })

  it('notifies with a skip count and still adds the accepted ones', async () => {
    const add = vi.fn()
    const notify = vi.fn()
    const good = fakeFile('a.jpg')
    const bad = { name: 'a.pdf', type: 'application/pdf' } as unknown as File
    await importFiles([good, bad], add, notify)
    expect(add).toHaveBeenCalledWith([good])
    expect(notify).toHaveBeenCalledWith('1 file skipped')
  })

  it('pluralizes the skip message and skips the add call when nothing is accepted', async () => {
    const add = vi.fn()
    const notify = vi.fn()
    const bad = { name: 'a.pdf', type: 'application/pdf' } as unknown as File
    await importFiles([bad, bad], add, notify)
    expect(add).not.toHaveBeenCalled()
    expect(notify).toHaveBeenCalledWith('2 files skipped')
  })

  it('does nothing for an empty file list', async () => {
    const add = vi.fn()
    const notify = vi.fn()
    await importFiles([], add, notify)
    expect(add).not.toHaveBeenCalled()
    expect(notify).not.toHaveBeenCalled()
  })
})
