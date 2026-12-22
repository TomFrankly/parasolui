/**
 * Work that couldn't be used, kept in this browser until the person has dealt with it: a page
 * changed in two places at once, words a closed tab left for a row deleted since, saved data the app
 * can't read. Nothing the kit saves is dropped without one of these.
 *
 * Each is an entry of its own in localStorage, `<key>:copy:<n>`. `SaveNotice` lists them, with Copy and Discard.
 */

/**
 * Why it wasn't used: `changed` (the same thing was changed elsewhere), `gone` (what it belongs to was
 * deleted), `unreadable` (saved data the app couldn't read), `older` (left by an earlier visit, and since typed over),
 * `refused` (the place it's saved to said no).
 */
export type CopyReason = 'changed' | 'gone' | 'unreadable' | 'older' | 'refused'
export type KeptCopy = {
	/** Its own name, for `discard`. */
	name: string
	/** The thing it's of, as its queue or source knows it (a row's id). */
	of: string
	/** What it is, in words, when what kept it knew ("Meeting notes"). */
	label?: string
	why: CopyReason
	/** When it was kept (ms). */
	at: number
	value: unknown
}

export class KeptCopies {
	#prefix: string | null
	#list = $state.raw<KeptCopy[]>([])

	/** `key`: the app's prefix in localStorage. Null keeps them for this visit only. */
	constructor(key: string | null) {
		this.#prefix = key === null ? null : `${key}:copy:`
		this.read()
	}
	/** What's kept, oldest first. Reactive. */
	get list(): readonly KeptCopy[] {
		return this.#list
	}
	/** Reads them again (another tab may have kept or discarded some). */
	read() {
		if (this.#prefix === null) return
		const found: KeptCopy[] = []
		try {
			for (let i = 0; i < localStorage.length; i++) {
				const name = localStorage.key(i)!
				if (!name.startsWith(this.#prefix)) continue
				const raw = localStorage.getItem(name) ?? ''
				try {
					found.push({ ...(JSON.parse(raw) as KeptCopy), name })
				} catch {
					found.push({ name, of: '', why: 'unreadable', at: 0, value: raw })
				}
			}
		} catch {
			// Blocked storage holds none.
		}
		this.#list = found.sort((a, b) => a.at - b.at)
	}
	/** Keeps one. False when the browser wouldn't take it: what it's a copy of must stay where it is then. */
	keep(copy: Omit<KeptCopy, 'name' | 'at'>): boolean {
		const value = JSON.stringify(copy.value)
		if (this.#list.some((c) => c.of === copy.of && JSON.stringify(c.value) === value)) return true
		const kept: KeptCopy = { ...copy, at: Date.now(), name: (this.#prefix ?? '') + Math.random().toString(36).slice(2) }
		try {
			if (this.#prefix !== null) localStorage.setItem(kept.name, JSON.stringify({ of: kept.of, label: kept.label, why: kept.why, at: kept.at, value: kept.value }))
		} catch {
			return false
		}
		this.#list = [...this.#list, kept]
		return true
	}
	/** Forgets one, or all of them: the person has it, or doesn't want it. */
	discard(name?: string) {
		for (const c of this.#list) {
			if (name !== undefined && c.name !== name) continue
			try {
				if (this.#prefix !== null) localStorage.removeItem(c.name)
			} catch {
				// Blocked: nothing there.
			}
		}
		this.#list = name === undefined ? [] : this.#list.filter((c) => c.name !== name)
	}
}
