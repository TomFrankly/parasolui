/**
 * `JSON.stringify` of deep state, for an effect that reads it again at every change (`persisted`): of a long value,
 * only the entries around the one that changed are read again, so a change to one saved view of 300 doesn't read the
 * others.
 *
 * What isn't state (a Date, an app's own class, a getter) can change with nothing to say so: a value that holds one
 * is read whole every time.
 */

import { untrack } from 'svelte'

/** A list or an object with a longer text than this is read in runs of its entries, each run's text kept. */
const LONG = 4000
const RUN = 8
/** What's directly in the value, with more entries than this, is taken to be long before it's read. */
const MANY = 20

/** A list or a plain object with no `toJSON`: held by deep state, it's deep state itself. */
function isPlain(v: object): boolean {
	const kind = Object.getPrototypeOf(v)
	return (kind === Object.prototype || kind === Array.prototype) && typeof (v as { toJSON?: unknown }).toJSON !== 'function'
}
/** A derived that the effect it's made in follows: one made in the effect's own run isn't followed, so it's made in another's. */
function made<T>(read: () => T): () => T {
	const maker = $derived.by(() => {
		const value = $derived.by(read)
		return () => value
	})
	return untrack(() => maker)
}
const keysOf = (v: object) => Reflect.ownKeys(v).filter((key) => typeof key === 'string')

/** A long list's or object's runs, and an object's keys. A run's text is an object, new each time, when something in it isn't state. */
type Runs = { keys: () => string[]; texts: (() => string | object)[] }

/** Reads values for one effect, and is held by it: what's kept lives as long as the effect does. */
export class StateText {
	/** The value was long when it was last read, and all of it state. */
	#keep: boolean
	/** The lists and objects found to be long. */
	#long = new WeakSet<object>()
	#runs = new WeakMap<object, Runs>()
	/** The text being made holds something that isn't state. */
	#opaque = false

	/** `length`: about how long the value's text is, if it's known. */
	constructor(length = 0) {
		this.#keep = length > LONG
	}

	/** `JSON.stringify(value)`. */
	read(value: unknown): string | undefined {
		this.#opaque = false
		let text: string | undefined
		try {
			if (typeof value !== 'object' || value === null || !isPlain(value)) return JSON.stringify(value)
			if (this.#keep) text = this.#kept(value, true)
			if (!this.#keep || this.#opaque) text = this.#whole(value)
		} catch {
			// What JSON can't hold (a loop, a BigInt) says so itself.
			text = JSON.stringify(value)
		}
		this.#keep = !this.#opaque && text !== undefined && text.length > LONG
		return text
	}

	/** The text of a list or an object, every entry read. */
	#whole(v: object): string {
		const text = Array.isArray(v) ? `[${this.#items(v, 0, v.length)}]` : `{${this.#fields(v, keysOf(v))}}`
		if (text.length > LONG) this.#long.add(v)
		return text
	}

	/** The same from its runs. */
	#kept(v: object, root = false): string {
		const list = Array.isArray(v)
		let runs = this.#runs.get(v)
		if (!runs) this.#runs.set(v, (runs = { keys: made(() => keysOf(v)), texts: [] }))
		const count = list ? v.length : runs.keys().length
		const out: string[] = []
		for (let i = 0; i * RUN < count; i++) {
			const text = (runs.texts[i] ??= this.#run(v, i * RUN, runs.keys, root))()
			if (typeof text !== 'string') this.#opaque = true
			else if (text) out.push(text)
		}
		runs.texts.length = Math.ceil(count / RUN)
		return list ? `[${out.join(',')}]` : `{${out.join(',')}}`
	}

	#run(v: object, from: number, keys: () => string[], root: boolean): () => string | object {
		// How many items, or which keys: a list that grows, or an object that gets a key, reads only its last run again.
		const names = made(() => (Array.isArray(v) ? Math.min(RUN, v.length - from) : JSON.stringify(keys().slice(from, from + RUN))))
		return made(() => {
			const outside = this.#opaque
			this.#opaque = false
			try {
				const run = names()
				const text = typeof run === 'number' ? this.#items(v as unknown[], from, from + run, true, root) : this.#fields(v, JSON.parse(run), true, root)
				return this.#opaque ? {} : text
			} finally {
				this.#opaque = outside
			}
		})
	}

	#items(v: unknown[], from: number, to: number, keep = false, root = false): string {
		const out: string[] = []
		for (let i = from; i < to; i++) {
			const item = v[i]
			const state = typeof item !== 'object' || item === null || !!Object.getOwnPropertyDescriptor(v, i)?.writable
			out.push(this.#entry(String(i), item, state, keep, root) ?? 'null')
		}
		return out.join(',')
	}

	#fields(v: object, keys: string[], keep = false, root = false): string {
		const out: string[] = []
		for (const key of keys) {
			const held = Object.getOwnPropertyDescriptor(v, key)
			if (!held?.enumerable) continue
			if (held.get) this.#opaque = true
			// Read from the state itself, not from `held`: Svelte before 5.57.1 follows no value read there.
			const text = this.#entry(key, (v as Record<string, unknown>)[key], !!held.writable, keep, root)
			if (text !== undefined) out.push(`${JSON.stringify(key)}:${text}`)
		}
		return out.join(',')
	}

	/**
	 * The text of one entry, or undefined where JSON has none. `state`: false for what a getter gives and what can't be
	 * written, which isn't state. `keep`: a long one is read in runs. `root`: it's directly in the value.
	 */
	#entry(key: string, v: unknown, state: boolean, keep: boolean, root: boolean): string | undefined {
		if (v === null) return 'null'
		if (typeof v !== 'object' && typeof v !== 'function' && typeof v !== 'bigint') return JSON.stringify(v)
		if (state && typeof v === 'object' && isPlain(v)) {
			if (root && !this.#long.has(v) && (Array.isArray(v) ? v : Reflect.ownKeys(v)).length > MANY) this.#long.add(v)
			return keep && this.#long.has(v) ? this.#kept(v) : this.#whole(v)
		}
		this.#opaque = true
		const text = JSON.stringify({ [key]: v })
		return text === '{}' ? undefined : text.slice(JSON.stringify(key).length + 2, -1)
	}
}
