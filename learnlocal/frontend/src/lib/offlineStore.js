/*
 * lib/offlineStore.js — Lightweight IndexedDB cache & offline sync queue (S1).
 *
 * Stores each student's offline study bundle (daily practice, flashcards,
 * quizzes, materials, class notes) and queues answers/reviews while outside
 * classroom Wi-Fi range. Automatically flushes on reconnect.
 */

const DB_NAME = 'learnlocal_offline_v1'
const DB_VERSION = 1
const BUNDLE_STORE = 'bundles'
const QUEUE_STORE = 'sync_queue'

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(BUNDLE_STORE)) {
        db.createObjectStore(BUNDLE_STORE, { keyPath: 'student_id' })
      }
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        const store = db.createObjectStore(QUEUE_STORE, { keyPath: 'id' })
        store.createIndex('by_student', 'student_id', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function saveOfflineBundle(studentId, bundle) {
  if (!studentId || !bundle) return
  try {
    const existing = await getOfflineBundle(studentId)
    const db = await openDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(BUNDLE_STORE, 'readwrite')
      tx.objectStore(BUNDLE_STORE).put({
        ...(existing || {}),
        ...bundle,
        student_id: studentId,
        cached_at: new Date().toISOString(),
      })
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
    })
  } catch (_) {}
}

export async function getOfflineBundle(studentId) {
  if (!studentId) return null
  try {
    const db = await openDb()
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(BUNDLE_STORE, 'readonly')
      const req = tx.objectStore(BUNDLE_STORE).get(studentId)
      req.onsuccess = () => resolve(req.result || null)
      req.onerror = () => reject(req.error)
    })
  } catch (_) {
    return null
  }
}

// Download the server's compact study pack into IndexedDB for offline use.
export async function downloadStudentBundle(studentId) {
  if (!studentId) throw new Error('Choose a learner before downloading study materials.')
  const res = await fetch(`/api/sync/student/${encodeURIComponent(studentId)}/bundle`)
  if (!res.ok) throw new Error(`Study pack download failed (${res.status}).`)
  const bundle = await res.json()
  await saveOfflineBundle(studentId, bundle)
  const saved = await getOfflineBundle(studentId)
  if (!saved) throw new Error('This device could not save the study pack.')
  return saved
}

export async function saveScannedPageOffline(studentId, page) {
  if (!studentId || !page?.page_id) throw new Error('The scanned page is missing its learner or page id.')
  const existing = await getOfflineBundle(studentId)
  const pages = Array.isArray(existing?.scanned_pages) ? existing.scanned_pages : []
  const nextPages = [page, ...pages.filter((item) => item.page_id !== page.page_id)].slice(0, 30)
  const oldCards = Array.isArray(existing?.flashcards) ? existing.flashcards : []
  const newCards = Array.isArray(page.flashcards) ? page.flashcards : []
  const cardIds = new Set(newCards.map((card) => card.id))
  const flashcards = [...newCards, ...oldCards.filter((card) => !cardIds.has(card.id))]
  await saveOfflineBundle(studentId, { scanned_pages: nextPages, flashcards })
  const saved = await getOfflineBundle(studentId)
  if (!saved?.scanned_pages?.some((item) => item.page_id === page.page_id)) {
    throw new Error('This device could not save the scanned page.')
  }
  return saved
}

export async function enqueueOfflineEvent(studentId, type, payload, eventId = null) {
  const id = eventId || `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const event = {
    id,
    student_id: studentId,
    type,
    payload,
    created_at: new Date().toISOString(),
  }
  const db = await openDb()
  await new Promise((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite')
    tx.objectStore(QUEUE_STORE).put(event)
    tx.oncomplete = resolve
    tx.onerror = () => reject(tx.error)
  })
  return event
}

export async function getQueuedEvents(studentId) {
  try {
    const db = await openDb()
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readonly')
      const idx = tx.objectStore(QUEUE_STORE).index('by_student')
      const req = idx.getAll(studentId)
      req.onsuccess = () => resolve(req.result || [])
      req.onerror = () => reject(req.error)
    })
  } catch (_) {
    return []
  }
}

export async function clearQueuedEvents(ids) {
  if (!ids?.length) return
  try {
    const db = await openDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readwrite')
      const store = tx.objectStore(QUEUE_STORE)
      ids.forEach((id) => store.delete(id))
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
    })
  } catch (_) {}
}

const _syncInFlight = new Map()

export async function syncStudentWithServer(studentId) {
  if (!studentId) return null
  if (_syncInFlight.has(studentId)) return _syncInFlight.get(studentId)
  const promise = (async () => {
    const queued = await getQueuedEvents(studentId)
    const res = await fetch('/api/sync/student', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        student_id: studentId,
        queued_events: queued.map(({ id, type, payload, created_at }) => ({
          id,
          type,
          payload,
          created_at,
        })),
      }),
    })
    if (!res.ok) throw new Error(`Sync failed: ${res.status}`)
    const data = await res.json()
    // B3: only clear events the server actually processed. Failed (poison)
    // events are reported in failed_ids and stay queued on-device for retry;
    // failed events are deliberately NOT in processed_ids, so a fallback to
    // clearing all queued ids must also subtract any reported failures.
    const failedIds = new Set(
      Array.isArray(data.failed_ids) ? data.failed_ids.map((f) => f?.id).filter(Boolean) : []
    )
    const processedIds = (
      Array.isArray(data.processed_ids) ? data.processed_ids : queued.map((e) => e.id)
    ).filter((id) => !failedIds.has(id))
    if (processedIds.length) {
      await clearQueuedEvents(processedIds)
    }
    if (data.bundle) {
      await saveOfflineBundle(studentId, data.bundle)
    }
    return data
  })().finally(() => {
    _syncInFlight.delete(studentId)
  })
  _syncInFlight.set(studentId, promise)
  return promise
}
