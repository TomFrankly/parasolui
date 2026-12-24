/**
 * Many small values remembered across visits, each under a key of its own in localStorage: a scroll
 * place per note, the folded headings of each page. `persisted` keeps one value and saves all of it at
 * each change, which is right for settings and wrong for something that grows with what's been opened.
 *
 *   const places = persistedMap<number>('myapp:place', { limit: 500 })
 *   places.set(note.id, scroller.scrollTop)     // writes this note's place and touches no other
 *   places.get(note.id)                         // undefined where there's none
 *
 * - Values are saved as JSON under `<prefix>:<id>`. `get` hands out a copy: change it and `set` it again.
 * - `get` in an effect or in markup runs again when that id's value changes, and only then.
 * - It keeps `limit` of them (1,000). Past that, the ones set longest ago go.
 * - Storage that throws (private windows, a full quota) loses nothing in this visit: the value stays in
 *   memory and is tried again with the next `set`. `onerror` hears each that failed.
 * - Two tabs write their own entries without touching each other's; for the same one, the last to set it
 *   wins. `get` always reads what's stored now, and `sync` runs its readers again when another tab sets it.
 */
import { createSubscriber } from 'svelte/reactivity'

export type PersistedMap<V> = {
	/** The value kept for `id`, or undefined. */
	get(id: string): V | undefined
	/** Keeps a value for `id`. Undefined deletes it. */
	set(id: string, value: V | undefined): void
	delete(id: string): void
}

export type PersistedMapOptions = {
	/** How many are kept; past that, the ones set longest ago go. Left out, 1,000. */
	limit?: number
	/** Rejects what was saved (it reads as undefined). */
	valid?: (value: unknown) => boolean
	/** Run what reads an entry again when another tab changes it. Left out, off. */
	sync?: boolean
	/** A save that failed, with what the storage threw. Left out, failures are silent. */
	onerror?: (error: unknown) => void
}

/** An entry as it's stored: when it was set, then its value. */
const ENTRY = /^\{"at":(\d+),"value":/
const timeOf = (text: string | null) => Number(ENTRY.exec(text ?? '')?.[1] ?? NaN)
const jsonOf = (text: string | null) => (text !== null && ENTRY.test(text) ? text.replace(ENTRY, '').slice(0, -1) : undefined)

export function persistedMap<V>(prefix: string, { limit = 1000, valid, sync = false, onerror }: PersistedMapOptions = {}): PersistedMap<V> {
	const start = `${prefix}:`
	/** What storage refused, until it takes it. */
	const unsaved = new Map<string, string>()
	/** What runs an entry's readers again, for as long as it has any. */
	const readers = new Map<string, { read: () => void; again: () => void }>()
	/** The ids stored and when each was set, longest ago first. Listed once an id is added, not before. */
	let ids: Map<string, number> | undefined
	/** The entry set last, as it was saved: setting it to the same again does nothing. */
	let last: { id: string; text: string } | undefined

	const stored = (id: string): string | null => {
		const kept = unsaved.get(id)
		if (kept !== undefined) return kept
		try {
			return localStorage.getItem(start + id)
		} catch {
			return null
		}
	}

	const heard = (e: StorageEvent) => {
		// No key: the other tab cleared all of storage.
		if (e.key === null) for (const r of readers.values()) r.again()
		else if (e.key.startsWith(start) && jsonOf(e.oldValue) !== jsonOf(e.newValue)) readers.get(e.key.slice(start.length))?.again()
	}
	/** Ties what's running to one entry. */
	const track = (id: string) => {
		const known = readers.get(id)
		if (known) return known.read()
		const made = { read: () => {}, again: () => {} }
		made.read = createSubscriber((again) => {
			made.again = again
			return () => {
				readers.delete(id)
				if (sync && !readers.size) window.removeEventListener('storage', heard)
			}
		})
		if (sync && !readers.size) window.addEventListener('storage', heard)
		readers.set(id, made)
		made.read()
	}

	const listed = () => {
		const found: [string, number][] = []
		for (let i = 0; i < localStorage.length; i++) {
			const key = localStorage.key(i)
			if (!key?.startsWith(start)) continue
			const at = timeOf(localStorage.getItem(key))
			// Something else's, under a name that starts the same way, is left alone.
			if (!Number.isNaN(at)) found.push([key.slice(start.length), at])
		}
		return new Map(found.sort((a, b) => a[1] - b[1]))
	}
	const put = (id: string, text: string) => {
		const added = !ids && localStorage.getItem(start + id) === null
		localStorage.setItem(start + id, text)
		unsaved.delete(id)
		if (added) ids = listed()
		if (!ids) return
		ids.delete(id)
		ids.set(id, timeOf(text))
		for (const [old, at] of ids) {
			if (ids.size <= limit || old === id) break
			const now = timeOf(localStorage.getItem(start + old))
			ids.delete(old)
			// Another tab has set it since: it takes its new place.
			if (now > at) ids.set(old, now)
			else {
				localStorage.removeItem(start + old)
				readers.get(old)?.again()
			}
		}
	}

	const map: PersistedMap<V> = {
		get(id) {
			if ($effect.tracking()) track(id)
			const text = stored(id)
			if (text === null || !ENTRY.test(text)) return undefined
			try {
				const { value } = JSON.parse(text) as { value: V }
				return valid && !valid(value) ? undefined : value
			} catch {
				return undefined
			}
		},
		set(id, value) {
			const json = JSON.stringify(value) as string | undefined
			if (json === undefined) return map.delete(id)
			const was = stored(id)
			const same = jsonOf(was) === json
			if (same && last?.id === id && last.text === was) return
			const text = `{"at":${Date.now()},"value":${json}}`
			try {
				put(id, text)
				last = { id, text }
				for (const [other, kept] of unsaved) put(other, kept)
			} catch (error) {
				// Refused, or one refused before still is.
				if (last?.text !== text && typeof window !== 'undefined') {
					unsaved.delete(id)
					unsaved.set(id, text)
					if (unsaved.size > limit) unsaved.delete(unsaved.keys().next().value!)
					onerror?.(error)
				}
			}
			if (!same) readers.get(id)?.again()
		},
		delete(id) {
			const was = stored(id)
			unsaved.delete(id)
			ids?.delete(id)
			try {
				localStorage.removeItem(start + id)
			} catch {
				// Nothing was kept there.
			}
			if (was !== null) readers.get(id)?.again()
		},
	}
	return map
}
