import type { NotificationRecord, Job, SavedJob, ScanRecord, Source, SourceState } from './types'

const DB_NAME = 'govjob-radar-mk'
const DB_VERSION = 1

export const STORES = {
  jobs: 'jobs',
  sources: 'sources',
  sourceStates: 'sourceStates',
  scans: 'scans',
  notifications: 'notifications',
  saved: 'saved',
  meta: 'meta',
} as const

let dbPromise: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'))
      return
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORES.jobs)) {
        const jobs = db.createObjectStore(STORES.jobs, { keyPath: 'id' })
        jobs.createIndex('detectedAt', 'detectedAt')
        jobs.createIndex('category', 'category')
        jobs.createIndex('sourceId', 'sourceId')
        jobs.createIndex('url', 'url')
      }
      if (!db.objectStoreNames.contains(STORES.sources)) db.createObjectStore(STORES.sources, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORES.sourceStates)) db.createObjectStore(STORES.sourceStates, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STORES.scans)) {
        const scans = db.createObjectStore(STORES.scans, { keyPath: 'id' })
        scans.createIndex('at', 'at')
      }
      if (!db.objectStoreNames.contains(STORES.notifications)) {
        const notes = db.createObjectStore(STORES.notifications, { keyPath: 'id' })
        notes.createIndex('at', 'at')
      }
      if (!db.objectStoreNames.contains(STORES.saved)) db.createObjectStore(STORES.saved, { keyPath: 'jobId' })
      if (!db.objectStoreNames.contains(STORES.meta)) db.createObjectStore(STORES.meta)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB could not be opened.'))
  })
  return dbPromise
}

function run<T>(store: string, mode: IDBTransactionMode, task: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode)
        const request = task(tx.objectStore(store))
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'))
      }),
  )
}

export async function getAll<T>(store: string): Promise<T[]> {
  return (await run<T[]>(store, 'readonly', (s) => s.getAll())) ?? []
}

export async function getOne<T>(store: string, key: IDBValidKey): Promise<T | undefined> {
  return run<T | undefined>(store, 'readonly', (s) => s.get(key))
}

export async function putMany<T>(store: string, items: T[]): Promise<void> {
  if (!items.length) return
  await open().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(store, 'readwrite')
        const os = tx.objectStore(store)
        for (const item of items) os.put(item)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed.'))
      }),
  )
}

export const put = <T>(store: string, item: T) => putMany(store, [item])

export async function remove(store: string, key: IDBValidKey): Promise<void> {
  await run(store, 'readwrite', (s) => s.delete(key))
}

export async function clearStore(store: string): Promise<void> {
  await run(store, 'readwrite', (s) => s.clear())
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return run<T | undefined>(STORES.meta, 'readonly', (s) => s.get(key))
}

export async function setMeta<T>(key: string, value: T): Promise<void> {
  await run(STORES.meta, 'readwrite', (s) => s.put(value, key))
}

/* Typed helpers used by the app. */
export const db = {
  jobs: () => getAll<Job>(STORES.jobs),
  saveJobs: (jobs: Job[]) => putMany(STORES.jobs, jobs),
  saveJob: (job: Job) => put(STORES.jobs, job),
  deleteJob: (id: string) => remove(STORES.jobs, id),
  sources: () => getAll<Source>(STORES.sources),
  saveSources: (sources: Source[]) => putMany(STORES.sources, sources),
  saveSource: (source: Source) => put(STORES.sources, source),
  deleteSource: (id: string) => remove(STORES.sources, id),
  sourceStates: () => getAll<SourceState & { id: string }>(STORES.sourceStates),
  saveSourceStates: (states: SourceState[]) => putMany(STORES.sourceStates, states),
  scans: () => getAll<ScanRecord>(STORES.scans),
  saveScan: (scan: ScanRecord) => put(STORES.scans, scan),
  clearScans: () => clearStore(STORES.scans),
  notifications: () => getAll<NotificationRecord>(STORES.notifications),
  saveNotification: (n: NotificationRecord) => put(STORES.notifications, n),
  clearNotifications: () => clearStore(STORES.notifications),
  saved: () => getAll<SavedJob>(STORES.saved),
  saveSaved: (s: SavedJob) => put(STORES.saved, s),
  deleteSaved: (jobId: string) => remove(STORES.saved, jobId),
  clear: async () => {
    await Promise.all([
      clearStore(STORES.jobs),
      clearStore(STORES.scans),
      clearStore(STORES.notifications),
      clearStore(STORES.saved),
      clearStore(STORES.sourceStates),
    ])
  },
}
