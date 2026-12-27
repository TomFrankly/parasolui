// A database in a worker, on a slow disk: closing the tab ends the worker, and what hadn't been written yet is gone.
type Ask = { id: number; key: string; value?: string }

const opened = new Promise<IDBDatabase>((done, fail) => {
	const req = indexedDB.open('unsaved-app', 1)
	req.onupgradeneeded = () => req.result.createObjectStore('kept')
	req.onsuccess = () => done(req.result)
	req.onerror = () => fail(req.error)
})

self.onmessage = async ({ data: { id, key, value } }: MessageEvent<Ask>) => {
	const db = await opened
	if (value !== undefined) await new Promise((r) => setTimeout(r, 400))
	const kept = db.transaction('kept', value === undefined ? 'readonly' : 'readwrite').objectStore('kept')
	const req = value === undefined ? kept.get(key) : kept.put(value, key)
	req.onsuccess = () => self.postMessage({ id, value: value === undefined ? req.result : null })
}
