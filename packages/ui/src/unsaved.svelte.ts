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
 *
 * Where saving can fail for good (the server says no), throw a `SaveRefused`: it isn't tried again,
 * and what was typed is kept as a copy (`copies`, shown by SaveNotice). Any other error means it couldn't be saved yet.
 */
import { KeptCopies } from './copies.svelte'
import { askBeforeLeaving, onPageLeave } from './page-leave'
import { SaveLine } from './save-line.svelte'

/** One thing to save: its newest value, or null when it was deleted. `at`: when it changed (ms), later for every later change. */
export type Change<T = unknown> = { id: string; value: T | null; at: number }

/**
 * The place it's saved to said no (not allowed, not valid): sending it again won't help. Throw it from
 * `save` for that alone; any other error is taken as "couldn't reach it" and tried again.
 */
export class SaveRefused extends Error {
	override name = 'SaveRefused'
}
/** Whether an error is a refusal (by its name, so one from another copy of this file, or a worker, counts). */
export const isRefused = (e: unknown): boolean => !!e && typeof e === 'object' && (e as Error).name === 'SaveRefused'

let latest = 0
/** A time for a change: now, and always later than the one before (and than any `seen`, for a clock set back). */
export function changeTime(seen = 0): number {
	return (latest = Math.max(Date.now(), latest + 1, seen + 1))
}

export type KeptUnsaved = {
	/** What earlier visits left, oldest first. */
	left(): Change[]
	/** How many changes of an earlier visit didn't fit in localStorage as it closed: they're lost, and the person should hear of it. */
	readonly missed: number
	/** What `left` answered with has been dealt with (saved, or kept as a copy), but for `still`: forgets the rest. */
	taken(still?: Change[]): void
	/** A save was confirmed: what's kept here is brought up to date, and gone once nothing is unsaved. */
	confirmed(): void
	/** Keeps what's unsaved now, as if the page were leaving. False when some of it didn't fit. */
	keep(): boolean
	/** Forgets everything kept under this key: by this tab, by others and by earlier visits. */
	clear(): void
	/** Stops listening for the page leaving. What's kept stays until its save is `confirmed`. */
	stop(): void
}

/** The last change of each thing. */
const newest = <T>(changes: Change<T>[]): Change<T>[] => [...new Map([...changes].sort((a, b) => a.at - b.at).map((c) => [c.id, c])).values()]
const isChange = (c: unknown): c is Change => !!c && typeof (c as Change).id === 'string' && typeof (c as Change).at === 'number'
/** A change as JSON, or null when it can't be: its value couldn't be read (`undefined`), or JSON can't hold it. */
const text = (c: Change): string | null => {
	try {
		return c.value === undefined ? null : JSON.stringify(c)
	} catch {
		return null
	}
}

/**
 * Keeps `unsaved()` in localStorage as the page leaves (closed, reloaded or hidden), then calls `save`. Each
 * open page has an entry of its own, so two tabs never write over each other's.
 *
 * localStorage holds about 5 MB. When not everything fits, the smallest changes are kept, and closing
 * the tab asks first ("Leave site?"), which also gives the save under way time to finish. A phone doesn't
 * ask, so the next visit is told how many are `missed`. A change whose `value` is undefined couldn't be read: it counts as one that didn't fit.
 */
export function keepUnsaved(key: string, unsaved: () => Change[], save: () => void): KeptUnsaved {
	const prefix = `${key}:unsaved:`
	const own = prefix + Math.random().toString(36).slice(2)
	let written = false
	let missed = 0
	/** The entries `left` read, as they were. */
	const read = new Map<string, { raw: string; changes: Change[] }>()

	const put = (changes: string[], missing: number): boolean => {
		try {
			localStorage.setItem(own, `[${[...changes, ...(missing ? [`{"missed":${missing}}`] : [])].join()}]`)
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
		const texts = all.map(text).filter((t) => t !== null)
		if (put(texts, all.length - texts.length)) return texts.length === all.length
		// An earlier entry would put older text back, so it goes even if nothing can take its place.
		forget(own)
		written = false
		let some = texts.sort((a, b) => a.length - b.length)
		while (some.length) {
			some = some.slice(0, some.length > 8 ? some.length >> 1 : -1)
			if (put(some, all.length - some.length)) break
		}
		return false
	}

	let fits = true
	let stop: () => void = () => {}
	if (typeof window !== 'undefined') {
		const heard = onPageLeave(() => {
			fits = write()
			save()
		})
		// Asks when some of it isn't kept anywhere yet.
		const asked = askBeforeLeaving(() => !fits)
		stop = () => {
			heard()
			asked()
		}
	}

	return {
		left() {
			missed = 0
			read.clear()
			try {
				for (let i = 0; i < localStorage.length; i++) {
					const name = localStorage.key(i)!
					if (!name.startsWith(prefix) || name === own) continue
					const raw = localStorage.getItem(name)!
					try {
						const all: unknown = JSON.parse(raw)
						if (!Array.isArray(all)) continue
						read.set(name, { raw, changes: all.filter(isChange) })
						for (const c of all) missed += Number((c as { missed?: number } | null)?.missed) || 0
					} catch {
						// Half written: there's no change to read in it. It's left as it is, and harms nothing.
					}
				}
			} catch {
				// Blocked storage has nothing in it.
			}
			return [...read.values()].flatMap((e) => e.changes).sort((a, b) => a.at - b.at)
		},
		get missed() {
			return missed
		},
		taken(still = []) {
			const stays = new Set(still.map((c) => `${c.at} ${c.id}`))
			for (const [name, { raw, changes }] of read) {
				const rest = changes.filter((c) => stays.has(`${c.at} ${c.id}`))
				if (rest.length && rest.length === changes.length) continue
				try {
					// Another open tab may have written its entry again since.
					if (localStorage.getItem(name) !== raw) continue
					if (!rest.length) localStorage.removeItem(name)
					else {
						const next = JSON.stringify(rest)
						localStorage.setItem(name, next)
						read.set(name, { raw: next, changes: rest })
						continue
					}
				} catch {
					// Blocked: nothing to forget.
				}
				read.delete(name)
			}
		},
		confirmed() {
			if (written) write()
		},
		keep: () => (fits = write()),
		clear() {
			const names: string[] = []
			try {
				for (let i = 0; i < localStorage.length; i++) names.push(localStorage.key(i)!)
			} catch {
				// Blocked: nothing there.
			}
			for (const name of names) if (name.startsWith(prefix)) forget(name)
			read.clear()
			written = false
			fits = true
		},
		stop,
	}
}

export type SaveQueueOptions<T> = {
	/** The app's prefix (`notes`), and the person's id where several sign in on one browser. */
	key: string
	/**
	 * Saves the changes (one a thing), all or none, and resolves once they're kept. Values are plain JSON.
	 * `left`: these come from an earlier visit or a save that failed a while ago, so another tab may have saved
	 * something newer since. Keep `at` with each row, and write one of these only where it's later than the row's.
	 * Throw a `SaveRefused` when it will never be taken; any other error, and it's tried again.
	 */
	save: (changes: Change<T>[], left: boolean) => Promise<unknown>
	/** How long (ms) after the last change it's saved. 300 unless given. Typing without a pause is saved every 1.5 s or so. */
	saveAfter?: number
	/** Called when saving starts failing (again if it fails after working once more). */
	onError?: (error: unknown) => void
}

export type SaveQueue<T> = {
	/** Settles once what the last visit left is saved: read the rows after it. Never rejects: `error` says when that failed (it's tried again). */
	readonly ready: Promise<void>
	/** Something isn't confirmed saved yet. Reactive. */
	readonly unsaved: boolean
	/** The last save's error, until everything is saved. Reactive. A failed save is tried again by itself. */
	readonly error: unknown
	/** What couldn't be used (typed over before it was saved, refused): kept until discarded. SaveNotice shows them. */
	readonly copies: KeptCopies
	/** A thing was added or changed. A function is called when the value is needed, so typing doesn't copy it on every key. */
	put(id: string, value: T | (() => T)): void
	/** A thing was deleted. */
	remove(id: string): void
	/** Saves what's waiting and settles once it's kept. Rejects when that fails; the changes stay here. */
	flush(): Promise<void>
	/**
	 * Drops what isn't saved, and every copy kept in this browser (signing out, an import over everything).
	 * Settles once a save already on its way has been answered: await it before emptying your own tables, or that save lands in them after.
	 */
	clear(): Promise<void>
	/** Saves what's waiting once more, then stops. If that save doesn't get there, the next visit has it. */
	stop(): void
}

export function saveQueue<T = unknown>(options: SaveQueueOptions<T>): SaveQueue<T> {
	const { key, save, saveAfter, onError } = options
	/** `again`: a save of it failed, so another tab may have saved something newer meanwhile. */
	type Waiting = { value: T | null | (() => T); at: number; again?: boolean }
	const waiting = new Map<string, Waiting>()
	/** The changes in the save under way. */
	let sent: Change<T>[] = []
	/** What earlier visits left that isn't saved yet. */
	let left: Change<T>[] = []
	let looked = false
	let unsaved = $state(false)
	const copies = new KeptCopies(key)

	// The latest time this browser gave a change of this queue: later ones stay later, whatever the clock does.
	const clock = `${key}:clock`
	let seen = 0
	try {
		seen = Number(localStorage.getItem(clock)) || 0
	} catch {
		// Blocked: the clock is trusted.
	}
	let ticked = false

	/** What's waiting, read now. One that throws comes back with no value, and its error. */
	const changes = (bad?: unknown[]): Change<T>[] =>
		[...waiting].map(([id, w]) => {
			try {
				return { id, value: (typeof w.value === 'function' ? (w.value as () => T)() : w.value) ?? null, at: w.at }
			} catch (e) {
				bad?.push(e)
				return { id, value: undefined as T, at: w.at }
			}
		})
	const kept = keepUnsaved(
		key,
		() => {
			if (ticked) {
				try {
					localStorage.setItem(clock, String(seen))
				} catch {
					// Full or blocked.
				}
			}
			return newest([...sent, ...changes()])
		},
		() => waiting.size && line.now(),
	)

	/** Whether what's waiting for a thing says the same as `c`. */
	const same = (c: Change<T>) => {
		const now = changes().find((w) => w.id === c.id)
		return !!now && text({ ...now, at: 0 }) === text({ ...c, at: 0 })
	}
	const count = () => (unsaved = waiting.size > 0 || sent.length > 0)
	/** Saves what earlier visits left. What was typed over before it got there (nobody saw it) is kept as a copy. */
	const replay = async () => {
		if (!looked) {
			looked = true
			left = newest(kept.left() as Change<T>[])
		}
		const over = left.filter((c) => waiting.has(c.id))
		for (const c of over) {
			if (c.value !== null && !same(c) && !copies.keep({ of: c.id, value: c.value, why: 'older' })) continue
			left = left.filter((l) => l !== c)
		}
		const now = left.filter((c) => !waiting.has(c.id))
		if (now.length) {
			try {
				await save(now, true)
			} catch (e) {
				if (!isRefused(e)) throw e
				for (const c of now) copies.keep({ of: c.id, value: c.value, why: 'changed' })
				line.fail(e)
			}
		}
		left = left.filter((c) => !now.includes(c))
		kept.taken(left)
	}
	const send = async () => {
		let failure: unknown
		let went = true
		await ready
		if (left.length) {
			try {
				await replay()
			} catch (e) {
				;[failure, went] = [e, false]
			}
		}
		const bad: unknown[] = []
		const batch = (sent = changes(bad).filter((c) => c.value !== undefined).map((c) => $state.snapshot(c) as Change<T>))
		const again = batch.some((c) => waiting.get(c.id)?.again)
		for (const c of batch) waiting.delete(c.id)
		try {
			if (batch.length) await save(batch, again)
		} catch (e) {
			// Cleared since: nobody wants it any more.
			if (sent === batch) {
				if (isRefused(e)) for (const c of batch) copies.keep({ of: c.id, value: c.value, why: 'changed' })
				// Back in line, unless changed since.
				else for (const c of batch) if (!waiting.has(c.id)) waiting.set(c.id, { value: c.value, at: c.at, again: true })
			}
			;[failure, went] = [e, false]
		}
		if (sent === batch) sent = []
		count()
		kept.confirmed()
		if (bad.length) [failure, went] = [bad[0], false]
		if (!went) throw failure
	}
	const line = new SaveLine({ waiting: () => waiting.size > 0 || left.length > 0, send, saveAfter, onError })

	const ready = Promise.resolve().then(async () => {
		const slow = setTimeout(() => line.fail(new Error('What the last visit left is still being saved.')), 15_000)
		try {
			await replay()
			if (kept.missed) line.fail(new Error(`${kept.missed === 1 ? 'A change' : `${kept.missed} changes`} from your last visit couldn’t be saved, or kept in this browser.`))
		} catch (e) {
			// It stays where it is, and is tried again.
			line.fail(e)
			line.retry()
		} finally {
			clearTimeout(slow)
		}
	})
	const add = (id: string, value: Waiting['value']) => {
		seen = changeTime(seen)
		ticked = true
		waiting.set(id, { value, at: seen })
		unsaved = true
		line.changed()
	}

	return {
		ready,
		copies,
		get unsaved() {
			return unsaved
		},
		get error() {
			return line.error
		},
		put: add,
		remove: (id) => add(id, null),
		flush: async () => {
			await ready
			await line.flush()
		},
		clear() {
			waiting.clear()
			sent = []
			left = []
			unsaved = false
			line.reset()
			kept.clear()
			copies.discard()
			ticked = false
			try {
				localStorage.removeItem(clock)
			} catch {
				// Blocked: nothing there.
			}
			return line.idle()
		},
		stop() {
			kept.stop()
			if (!waiting.size && !sent.length) return line.stop()
			// Kept first: this last save may not get there.
			kept.keep()
			line.stop()
		},
	}
}
