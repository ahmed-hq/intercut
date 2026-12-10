import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearProject, loadProject, saveProject } from './db.ts'
import type { PersistedProject } from '../../lib/persistence.ts'

/**
 * A minimal stand-in for the browser's IndexedDB, covering exactly the
 * narrow slice `db.ts` uses: one database, one object store, put/get/delete
 * by a fixed key. Real IDBRequest callbacks fire as a later task, so this
 * does too (setTimeout), which is what lets `db.ts`'s synchronous
 * `request.onsuccess = ...` assignment land before anything fires.
 */
function createFakeIndexedDB(options: { failPutWith?: DOMException } = {}) {
  const databases = new Map<string, { version: number; stores: Map<string, Map<unknown, unknown>> }>()

  function makeRequest<T>(run: (resolve: (value: T) => void, reject: (error: unknown) => void) => void) {
    const request = {
      result: undefined as T | undefined,
      error: undefined as unknown,
      onsuccess: null as (() => void) | null,
      onerror: null as (() => void) | null,
    }
    setTimeout(() => {
      run(
        (value) => {
          request.result = value
          request.onsuccess?.()
        },
        (error) => {
          request.error = error
          request.onerror?.()
        },
      )
    }, 0)
    return request
  }

  function fakeDb(db: { version: number; stores: Map<string, Map<unknown, unknown>> }) {
    return {
      objectStoreNames: { contains: (name: string) => db.stores.has(name) },
      createObjectStore(name: string) {
        db.stores.set(name, new Map())
      },
      transaction(storeName: string) {
        const store = db.stores.get(storeName)!
        return {
          onabort: null,
          objectStore: () => ({
            put: (value: unknown, key: unknown) =>
              makeRequest((resolve, reject) => {
                if (options.failPutWith) {
                  reject(options.failPutWith)
                  return
                }
                store.set(key, value)
                resolve(undefined)
              }),
            get: (key: unknown) => makeRequest((resolve) => resolve(store.get(key))),
            delete: (key: unknown) =>
              makeRequest((resolve) => {
                store.delete(key)
                resolve(undefined)
              }),
          }),
        }
      },
      close() {},
    }
  }

  return {
    open(name: string, version: number) {
      const request = {
        result: undefined as ReturnType<typeof fakeDb> | undefined,
        error: undefined as unknown,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onupgradeneeded: null as (() => void) | null,
      }
      setTimeout(() => {
        let db = databases.get(name)
        const isNew = !db
        if (!db) {
          db = { version, stores: new Map() }
          databases.set(name, db)
        }
        request.result = fakeDb(db)
        if (isNew || db.version < version) {
          db.version = version
          request.onupgradeneeded?.()
        }
        request.onsuccess?.()
      }, 0)
      return request
    },
  }
}

const sample: PersistedProject = {
  version: 1,
  slides: [{ id: '1', file: new File([new Blob(['x'])], 'a.jpg', { type: 'image/jpeg' }) }],
  name: 'My video',
  defaultDuration: 0.6,
  ratio: '4:3',
  fit: 'fill',
}

describe('persistence db', () => {
  beforeEach(() => {
    vi.stubGlobal('indexedDB', createFakeIndexedDB())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads undefined when nothing has been saved', async () => {
    await expect(loadProject()).resolves.toBeUndefined()
  })

  it('saves and loads a project back', async () => {
    await saveProject(sample)
    await expect(loadProject()).resolves.toEqual(sample)
  })

  it('a second save overwrites the first', async () => {
    await saveProject(sample)
    const updated = { ...sample, name: 'Renamed' }
    await saveProject(updated)
    await expect(loadProject()).resolves.toEqual(updated)
  })

  it('clear removes the saved project', async () => {
    await saveProject(sample)
    await clearProject()
    await expect(loadProject()).resolves.toBeUndefined()
  })

  it('creates the object store on the very first open, even across calls', async () => {
    // Two independent operations, each opening the database fresh: the
    // second must still find the store the first one's upgrade created.
    await saveProject(sample)
    await saveProject({ ...sample, name: 'Still there' })
    await expect(loadProject()).resolves.toMatchObject({ name: 'Still there' })
  })

  it('rejects when the underlying put fails (e.g. a quota error)', async () => {
    vi.stubGlobal(
      'indexedDB',
      createFakeIndexedDB({ failPutWith: new DOMException('quota exceeded', 'QuotaExceededError') }),
    )
    await expect(saveProject(sample)).rejects.toMatchObject({ name: 'QuotaExceededError' })
  })
})
