/**
 * The IndexedDB adapter. One database, one object store, one record — there
 * is exactly one project (see CLAUDE.md: no saved-projects list, no cloud
 * sync), so every read/write targets the same fixed key.
 *
 * This is the only place that touches `indexedDB` directly; everything else
 * works with the plain `PersistedProject` shape from `src/lib/persistence.ts`.
 * Kept deliberately thin — a few small promises wrapping the callback API —
 * so the one thing worth testing carefully (the save/load/clear contract) is
 * easy to verify against a fake `indexedDB` global.
 */

import type { PersistedProject } from '../../lib/persistence.ts'

const DB_NAME = 'intercut'
const DB_VERSION = 1
const STORE_NAME = 'project'
const RECORD_KEY = 'current'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'))
  })
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode)
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
      const request = run(tx.objectStore(STORE_NAME))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
    })
  } finally {
    db.close()
  }
}

/** Save the whole project as one record, overwriting whatever was there. */
export async function saveProject(record: PersistedProject): Promise<void> {
  await withStore('readwrite', (store) => store.put(record, RECORD_KEY))
}

/** The saved project, or undefined if nothing has been saved yet. */
export async function loadProject(): Promise<PersistedProject | undefined> {
  const result = await withStore<PersistedProject | undefined>('readonly', (store) =>
    store.get(RECORD_KEY) as IDBRequest<PersistedProject | undefined>,
  )
  return result ?? undefined
}

/** Drop the saved project (the "New" action persists an empty one via a save instead; this is for explicitly wiping storage). */
export async function clearProject(): Promise<void> {
  await withStore('readwrite', (store) => store.delete(RECORD_KEY))
}
