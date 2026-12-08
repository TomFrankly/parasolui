/**
 * What the catalog keeps between visits: the Views sample data with its pictures, the Cover
 * example. Through the dev server (always, for the catalog) it's on disk, so every browser sees the
 * same copy (scripts/kept.mjs): pictures held as data addresses are stored as files first and kept
 * as their addresses. A build with no dev server, and the browser tests, keep it in this browser's
 * IndexedDB instead.
 * Every call fails quietly (to `null`, or nothing saved).
 */
const API = '/__catalog/kept'
const DB = 'parasol-catalog'
const STORE = 'kept'

let opened: Promise<IDBDatabase> | null = null
const db = () =>
	(opened ??= new Promise((resolve, reject) => {
		const req = indexedDB.open(DB, 1)
		req.onupgradeneeded = () => req.result.createObjectStore(STORE)
		req.onsuccess = () => resolve(req.result)
		req.onerror = () => reject(req.error)
	}))

async function run<T>(mode: IDBTransactionMode, ask: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	const d = await db()
	return new Promise((resolve, reject) => {
		const req = ask(d.transaction(STORE, mode).objectStore(STORE))
		req.onsuccess = () => resolve(req.result)
		req.onerror = () => reject(req.error)
	})
}

async function localGet<T>(key: string): Promise<T | null> {
	try {
		return ((await run('readonly', (s) => s.get(key))) as T | undefined) ?? null
	} catch {
		return null
	}
}
async function localSet(key: string, value: unknown): Promise<void> {
	try {
		await (value == null ? run('readwrite', (s) => s.delete(key)) : run('readwrite', (s) => s.put(value, key)))
	} catch {
		// Storage off: it lasts until reload.
	}
}

/**
 * The dev server answers (the catalog is run with it); a build has no such server. Browser tests
 * (navigator.webdriver) share the dev server, so they keep things in their own browser instead:
 * never in what you keep, and each test starts fresh.
 */
const onDisk = import.meta.env.DEV && !navigator.webdriver

/** Picture files already stored, by their data address: each is sent once. */
const stored = new Map<string, Promise<string>>()
async function store(dataUrl: string): Promise<string> {
	let url = stored.get(dataUrl)
	if (!url) {
		url = fetch(dataUrl)
			.then((r) => r.blob())
			.then((blob) => fetch(`${API}/files`, { method: 'POST', body: blob, headers: { 'content-type': blob.type } }))
			.then(async (r) => {
				if (!r.ok) throw new Error((await r.json()).error)
				return ((await r.json()) as { url: string }).url
			})
		stored.set(dataUrl, url)
		url.catch(() => stored.delete(dataUrl))
	}
	return url
}
/** `value` with every picture data address swapped for its stored file's address. */
async function withFiles(value: unknown): Promise<unknown> {
	if (typeof value === 'string') return value.startsWith('data:image/') ? store(value).catch(() => value) : value
	if (Array.isArray(value)) return Promise.all(value.map(withFiles))
	if (value && typeof value === 'object') return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await withFiles(v)])))
	return value
}

export async function keptGet<T>(key: string): Promise<T | null> {
	if (!onDisk) return localGet<T>(key)
	try {
		const r = await fetch(`${API}/data/${key}`)
		if (r.ok) return (await r.json()) as T
		// Nothing on disk yet: what this browser kept before the catalog kept things on disk.
		return r.status === 404 ? localGet<T>(key) : null
	} catch {
		return null
	}
}

export async function keptSet(key: string, value: unknown): Promise<void> {
	if (!onDisk) return localSet(key, value)
	try {
		if (value == null) await fetch(`${API}/data/${key}`, { method: 'DELETE' })
		else await fetch(`${API}/data/${key}`, { method: 'PUT', body: JSON.stringify(await withFiles(value)), headers: { 'content-type': 'application/json' } })
		void localSet(key, null)
	} catch {
		// The server didn't answer: it lasts until reload.
	}
}
