const DB_NAME = 'dna-analyzer-raw-profiles'
const DB_VERSION = 1
const STORE_NAME = 'profiles'

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'))
      return
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }

    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'))
  })
}

function runRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

export async function saveRawProfile(profile) {
  const db = await openDatabase()
  const transaction = db.transaction(STORE_NAME, 'readwrite')
  const store = transaction.objectStore(STORE_NAME)
  await runRequest(store.put({
    id: profile.id,
    snps: profile.snps,
    loci: profile.loci,
  }))
}

export async function loadRawProfiles(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return new Map()

  const db = await openDatabase()
  const transaction = db.transaction(STORE_NAME, 'readonly')
  const store = transaction.objectStore(STORE_NAME)
  const entries = await Promise.all(ids.map(id => runRequest(store.get(id))))

  return new Map(
    entries
      .filter(Boolean)
      .map(entry => [entry.id, { snps: entry.snps, loci: entry.loci }]),
  )
}

export async function deleteRawProfile(id) {
  if (!id) return

  const db = await openDatabase()
  const transaction = db.transaction(STORE_NAME, 'readwrite')
  const store = transaction.objectStore(STORE_NAME)
  await runRequest(store.delete(id))
}

export async function clearRawProfiles() {
  const db = await openDatabase()
  const transaction = db.transaction(STORE_NAME, 'readwrite')
  const store = transaction.objectStore(STORE_NAME)
  await runRequest(store.clear())
}
