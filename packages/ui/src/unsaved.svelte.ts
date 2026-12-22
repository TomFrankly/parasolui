/**
 * Saving that survives the page going away. An app that saves through a worker, IPC or a server
 * sends a message and waits. When the tab closes, the message may never arrive, and what was
 * typed in the last moment is gone. So as the page leaves, whatever isn't confirmed saved is also
 * put in localStorage, which is written before the page is let go; the next visit saves it.
 *
 * `saveQueue` is for an app with its own tables: it collects changes, saves them a moment later,
 * one save at a time, tries a failed one again, and does the above.
 *
 *   const queue = saveQueue<Note>({ key: 'notes', save: (changes, left) => db.save(changes, left) })
 *   await queue.ready                          // what the last visit left is saved: read the rows now
 *   queue.put(note.id, () => noteOf(note.id))  // on each change
 *   queue.remove(note.id)
 *   await queue.flush()                        // before an export or a reload
 *
 * `persistSource` (with a `store`) and `QuerySource` (`keepUnsaved`) do it by themselves.
 */
import { onPageLeave } from './page-leave'

/** One thing to save: its newest value, or null when it was deleted. `at`: when it changed (ms), later for every later change. */
export type Change<T = unknown> = { id: string; value: T | null; at: number }

let latest = 0
/** A time for a change: now, and always later than the one before (and than any `seen`, for a clock set back). */
export function changeTime(seen = 0): number {
	return (latest = Math.max(Date.now(), latest + 1, seen + 1))
}

export type KeptUnsaved = {
	/** What earlier visits left, oldest first. */
	left(): Change[]
	/** What `left` answered with has been dealt with (saved, or found to be old): forgets it. */
	taken(): void
	/** A save was confirmed: what's kept here is brought up to date, and gone once nothing is unsaved. */
	confirmed(): void
	/** Forgets everything kept, here and by earlier visits. */
	clear(): void
	/** Stops listening for the page leaving. */
	stop(): void
}

/** The last change of each thing. */
const newest = <T>(changes: Change<T>[]): Change<T>[] => [...new Map(changes.map((c) => [c.id, c])).values()]
const isChange = (c: unknown): c is Change => !!c && typeof (c as Change).id === 'string' && typeof (c as Change).at === 'number'

/**
 * Keeps `unsaved()` in localStorage as the page leaves (closed, reloaded or hidden), then calls `save`. Each
 * open page has an entry of its own, so two tabs never write over each other's.
 *
 * localStorage holds about 5 MB. When not everything fits, the smallest changes are kept, and closing
 * the tab asks first ("Leave site?"), which also gives the save under way time to finish.
 */
export function keepUnsaved(key: string, unsaved: () => Change[], save: () => void): KeptUnsaved {
	const prefix = `${key}:unsaved:`
	const own = prefix + Math.random().toString(36).slice(2)
	let written = false
	/** The entries `left` read, as they were. */
	const read = new Map<string, string>()

	const put = (changes: Change[]): boolean => {
		try {
			localStorage.setItem(own, JSON.stringify(changes))
			return (written = true)
		} catch {
			return false
		}
	}
	const forget = (name: string) => {
		try {
			localStorage.removeItem(name)
		} catch {
			// Blocked: there's nothing in it either.
		}
	}
	/** Writes what's unsaved now; false when some of it didn't fit. */
	const write = (): boolean => {
		const all = unsaved()
		if (!all.length) {
			if (written) forget(own)
			written = false
			return true
		}
		if (put(all)) return true
		// An earlier entry would put older text back, so it goes even if nothing can take its place.
		forget(own)
		written = false
		let some = all.map((c) => ({ c, size: JSON.stringify(c).length })).sort((a, b) => a.size - b.size)
		while (some.length > 1) {
			some = some.slice(0, some.length > 8 ? some.length >> 1 : -1)
			if (put(some.map((s) => s.c))) break
		}
		return false
	}

	let fits = true
	/** Asks before closing when some of it isn't kept anywhere yet (added after onPageLeave's, so it runs after it). */
	const ask = (e: Event) => {
		if (!fits) e.preventDefault()
	}
	let stop: () => void = () => {}
	if (typeof window !== 'undefined') {
		const heard = onPageLeave(() => {
			fits = write()
			save()
		})
		window.addEventListener('beforeunload', ask)
		stop = () => {
			heard()
			window.removeEventListener('beforeunload', ask)
		}
	}

	return {
		left() {
			const out: Change[] = []
			try {
				for (let i = 0; i < localStorage.length; i++) {
					const name = localStorage.key(i)!
					if (!name.startsWith(prefix) || name === own) continue
					const raw = localStorage.getItem(name)!
					read.set(name, raw)
					try {
						const changes: unknown = JSON.parse(raw)
						if (Array.isArray(changes)) out.push(...changes.filter(isChange))
					} catch {
						// Not ours to read: `taken` clears it.
					}
				}
			} catch {
				// Blocked storage has nothing in it.
			}
			return out.sort((a, b) => a.at - b.at)
		},
		taken() {
			for (const [name, raw] of read) {
				try {
					// Another open tab may have written its entry again since.
					if (localStorage.getItem(name) === raw) localStorage.removeItem(name)
				} catch {
					// Blocked: nothing to forget.
				}
			}
			read.clear()
		},
		confirmed() {
			if (written) write()
		},
		clear() {
			for (const name of [own, ...read.keys()]) forget(name)
			read.clear()
			written = false
		},
		stop,
	}
}

export type SaveQueueOptions<T> = {
	/** The app's prefix (`notes`), and the person's id where several sign in on one browser. */
	key: string
	/**
	 * Saves the changes (one a thing), all or none, and resolves once they're kept. Values are plain JSON.
	 * `left`: these come from an earlier visit, so another tab may have saved something newer
	 * since. Keep `at` with each row, and write one of these only where it's later than the row's.
	 */
	save: (changes: Change<T>[], left: boolean) => Promise<unknown>
	/** How long (ms) after the last change it's saved. 300 unless given. */
	saveAfter?: number
	/** Called when saving starts failing (again if it fails after working once more). */
	onError?: (error: unknown) => void
}

export type SaveQueue<T> = {
	/** Settles once what the last visit left is saved: read the rows after it. Never rejects: `error` says when that failed. */
	readonly ready: Promise<void>
	/** Something isn't confirmed saved yet. Reactive. */
	readonly unsaved: boolean
	/** The last save's error, or null while saving works. Reactive. A failed save is tried again by itself. */
	readonly error: unknown
	/** A thing was added or changed. A function is called when the value is needed, so typing doesn't copy it on every key. */
	put(id: string, value: T | (() => T)): void
	/** A thing was deleted. */
	remove(id: string): void
	/** Saves what's waiting and settles once it's kept. Rejects when that fails; the changes stay here. */
	flush(): Promise<void>
	/** Drops what isn't saved (signing out, an import over everything). */
	clear(): void
	/** Stops saving. */
	stop(): void
}

export function saveQueue<T = unknown>(options: SaveQueueOptions<T>): SaveQueue<T> {
	const { key, save, saveAfter = 300, onError } = options
	type Waiting = { value: T | null | (() => T); at: number }
	const waiting = new Map<string, Waiting>()
	/** The changes in the save under way. */
	let sent: Change<T>[] = []
	let running: Promise<void> | null = null
	let timer: ReturnType<typeof setTimeout> | undefined
	let tries = 0
	let error = $state.raw<unknown>(null)
	let unsaved = $state(false)

	const changes = (): Change<T>[] => [...waiting].map(([id, w]) => ({ id, value: typeof w.value === 'function' ? (w.value as () => T)() : w.value, at: w.at }))
	const kept = keepUnsaved(key, () => newest([...sent, ...changes()]), () => soon(0))

	const failed = (e: unknown) => {
		if (error === null) onError?.(e)
		error = e
	}
	const soon = (after: number) => {
		clearTimeout(timer)
		if (after) timer = setTimeout(() => void flush().catch(() => {}), after)
		else void flush().catch(() => {})
	}

	const ready = Promise.resolve().then(async () => {
		// Something changed here already is newer than what was left.
		const left = newest(kept.left() as Change<T>[]).filter((c) => !waiting.has(c.id))
		try {
			if (left.length) await save(left, true)
			kept.taken()
		} catch (e) {
			// It stays where it is for the next visit.
			failed(e)
		}
	})

	const run = async () => {
		await ready
		while (waiting.size) {
			const batch = (sent = changes().map((c) => $state.snapshot(c) as Change<T>))
			waiting.clear()
			try {
				await save(batch, false)
			} catch (e) {
				// Back in line, unless changed or cleared since.
				if (sent === batch) for (const c of batch) if (!waiting.has(c.id)) waiting.set(c.id, c)
				sent = []
				failed(e)
				if (waiting.size) soon(Math.min(60_000, 1000 * 2 ** tries++))
				throw e
			}
			sent = []
			tries = 0
			error = null
			unsaved = waiting.size > 0
			kept.confirmed()
		}
	}
	const flush = async () => {
		clearTimeout(timer)
		await ready
		// Again for a change made as the last save ended.
		while (waiting.size || running) await (running ??= run().finally(() => (running = null)))
	}
	const add = (id: string, value: Waiting['value']) => {
		waiting.set(id, { value, at: changeTime() })
		unsaved = true
		soon(Math.max(1, saveAfter))
	}

	return {
		ready,
		get unsaved() {
			return unsaved
		},
		get error() {
			return error
		},
		put: add,
		remove: (id) => add(id, null),
		flush,
		clear() {
			clearTimeout(timer)
			waiting.clear()
			sent = []
			unsaved = false
			kept.clear()
		},
		stop() {
			clearTimeout(timer)
			kept.stop()
		},
	}
}
