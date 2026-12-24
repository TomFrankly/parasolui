/**
 * Makes a source that isn't Svelte state (a store over files, a plain class) redraw the views:
 * every read through the returned source is tied to its `subscribe`, so a change from outside
 * (a CLI wrote the file) reruns whatever read it. A source without `subscribe`, or one whose data
 * is Svelte state already (`reactive`, MemorySource), comes back as is: tying every read to every
 * change would redraw all of a table's values for one edit.
 *
 * What the source changed in place (a property's name, a list of values it pushed onto) reads as a
 * new object from then on (./in-place), so what's drawn from it is drawn again.
 */
import { createSubscriber } from 'svelte/reactivity'
import type { CellData, DataSource, Field, SourceChange } from './core/model'
import { inPlace } from './in-place'

/** How many rows' changes are told apart: past it, any row may have changed. */
const MANY = 1000

/** With `adds`, `addRow` isn't there while `can.addRow` is false (view-model's asViewed). */
export function tracked<S extends DataSource>(source: S, adds = false): S {
	if (!source.subscribe || source.reactive) return source
	/** Whether anything drawn listens, and how often it has heard or begun to: the properties and pages are looked over once for each. */
	let listening = false
	let heard = 0
	/** When a change last named each row, and when one last named none (so any may have changed). */
	const named = new Map<string, number>()
	let any = 0
	const track = createSubscriber((update) => {
		listening = true
		any = ++heard
		const stop = source.subscribe!((change?: SourceChange) => {
			heard++
			const rows = change?.changes ? change.changes.map((c) => c.row) : change?.rows
			if (rows?.length && named.size + rows.length < MANY) for (const row of rows) named.set(row, heard)
			else (any = heard), named.clear()
			update()
		})
		return () => {
			listening = false
			stop?.()
		}
	})
	const bound = boundOn(source)
	const look = inPlace()

	let held: { from: readonly Field[]; heard: number; now: Field[] } | null = null
	const fields = (from: Field[]): Field[] => {
		if (!held || !listening || held.heard !== heard || held.from !== from) held = { from, heard, now: look(from) }
		return held.now
	}
	const cells = new WeakMap<object, CellData & { now: CellData }>()
	/** Every value drawn is asked for here, so its parts are told apart by name rather than looked over with `look`. */
	const cell = (from: CellData): CellData => {
		if (typeof from !== 'object' || from === null) return from
		const { value: v, origin, formula: f, error } = from
		const value = typeof v === 'object' ? look(v) : v
		const formula = typeof f === 'object' ? look(f) : f
		const was = cells.get(from)
		if (was && Object.is(was.value, value) && was.origin === origin && Object.is(was.formula, formula) && was.error === error) return was.now
		const now = !was && Object.is(value, v) && Object.is(formula, f) ? from : { ...from, value, origin, formula, error }
		cells.set(from, { value, origin, formula, error, now })
		return now
	}
	/** A page is long, so it's looked over when a change has named its row, or no rows. */
	const pages = new WeakMap<object, { heard: number; now: unknown }>()
	const page = (from: unknown, row: string): unknown => {
		if (typeof from !== 'object' || from === null) return from
		const was = pages.get(from)
		if (was && listening && was.heard >= any && was.heard >= (named.get(row) ?? 0)) return was.now
		const now = look(from)
		pages.set(from, { heard, now })
		return now
	}
	type Read = (...args: never[]) => unknown
	/** The reads whose answers are looked over, each made once. */
	const reads = new WeakMap<Read, Read>()
	const looked = (read: unknown, over: (v: unknown, ...args: never[]) => unknown): unknown => {
		if (typeof read !== 'function') return read
		let b = reads.get(read as Read)
		if (!b) reads.set(read as Read, (b = (...args) => over(read.apply(source, args), ...args)))
		return b
	}
	const hides = (prop: PropertyKey) => adds && prop === 'addRow' && source.can.addRow === false
	return new Proxy(source, {
		get(target, prop) {
			track()
			if (hides(prop)) return undefined
			// Read on the source itself (not the proxy), so its private fields and getters work.
			const v = Reflect.get(target, prop, target)
			if (prop === 'fields') return fields(v as Field[])
			if (prop === 'cell') return looked(v, cell as (v: unknown) => unknown)
			if (prop === 'trashed' || prop === 'relationTargets') return looked(v, look)
			if (prop === 'body' || prop === 'previewBody') return looked(v, page as (v: unknown, ...args: never[]) => unknown)
			return bound(v)
		},
		has(target, prop) {
			if (adds && prop === 'addRow') track()
			return !hides(prop) && Reflect.has(target, prop)
		},
	})
}

/**
 * A wrapper's way to hand out the source's methods bound to it: each method bound once and kept, not
 * bound again on every read (a view reads `cell` once per value it draws). A method set anew on the
 * source is a new function and gets its own.
 */
export function boundOn(target: object): (v: unknown) => unknown {
	const made = new WeakMap<(...a: never[]) => unknown, unknown>()
	return (v) => {
		if (typeof v !== 'function') return v
		let b = made.get(v as (...a: never[]) => unknown)
		if (!b) made.set(v as (...a: never[]) => unknown, (b = v.bind(target)))
		return b
	}
}
