/**
 * Makes a source that isn't Svelte state (a store over files, a plain class) redraw the views:
 * every read through the returned source is tied to its `subscribe`, so a change from outside
 * (a CLI wrote the file) reruns whatever read it. A source without `subscribe`, or one whose data
 * is Svelte state already (`reactive`, MemorySource), comes back as is.
 *
 * A change that says what it is (SourceChange `changes`) wakes only what it could have changed: the
 * values and pages of the rows it names, the columns of the fields, the order of the rows when some
 * came, went or moved. Values worked out from others (a formula, a relation's names, a read-only
 * field) aren't in it, so those wake for any change. One without `changes`, or whose list is empty, wakes everything.
 *
 * What the source changed in place (a property's name, a list of values it pushed onto) reads as a
 * new object from then on (./in-place), so what's drawn from it is drawn again.
 */
import { untrack } from 'svelte'
import { createSubscriber } from 'svelte/reactivity'
import type { CellData, DataSource, Field, SourceChange, Value } from './core/model'
import { inPlace, opaque } from './in-place'

/** How many rows' changes are told apart: past it, any row may have changed. */
const MANY = 1000

/** What reads of a source wait on, each bumped by the changes that touch it. */
class Signals {
	/** Everything at once: a change that doesn't say what it is. */
	all = $state(0)
	/** Every change. */
	any = $state(0)
	/** The rows' order: one came, went or moved. */
	list = $state(0)
	rows = $state<Record<string, number>>({})
	columns = $state<Record<string, number>>({})
	/** The source's own properties (`fields`, `can`, `loading`, …), by name. */
	props = $state<Record<PropertyKey, number>>({})
}

/** What the views ask of a source to change it: nothing in them answers with what the source holds. */
const CHANGES = new Set<PropertyKey>(['write', 'writeText', 'transact', 'followUp', 'addRow', 'addRows', 'removeRows', 'moveRows', 'reorder', 'restoreRows', 'purgeRows', 'addField', 'updateField', 'removeField', 'moveField', 'duplicateField', 'setFormula', 'setReverse', 'setBody', 'putImage', 'uploadFile', 'undo', 'redo', 'subscribe'])
/** A value the app types and stores, so it changes only when its row is named. */
const stored = (f: Field | undefined): boolean => !!f && f.formula === undefined && !f.computed && !f.readOnly && !f.auto && f.kind === undefined && f.type !== 'ref'

/** With `adds`, `addRow` and `addRows` aren't there while `can.addRow` is false (view-model's asViewed). */
export function tracked<S extends DataSource>(source: S, adds = false): S {
	if (!source.subscribe || source.reactive) return source
	/** Whether anything drawn listens, and how often it has heard or begun to: the properties and pages are looked over once for each. */
	let listening = false
	let heard = 0
	/** When a change last named each row, and when one last named none (so any may have changed). */
	const named = new Map<string, number>()
	let any = 0
	const signals = new Signals()
	const own = (prop: PropertyKey): unknown => Reflect.get(source, prop, source)
	/** The properties something drawn has read, as they were: `UNSURE` when it wasn't always the same. */
	const props = new Map<PropertyKey, unknown>()
	const UNSURE = {}
	/** The rows as they were read, the list itself and what was in it. */
	let ids: { list: readonly string[]; held: readonly string[] } | null = null
	const reordered = () => {
		if (!ids) return false
		const { list, held } = ids
		const now = source.rows
		return now !== list || now.length !== held.length || now.some((id, i) => id !== held[i])
	}
	const everything = () => {
		signals.rows = {}
		signals.columns = {}
		signals.all++
		signals.any++
	}
	/** Wakes what waits on the rows' order or a property of the source, where it's another by now. */
	const others = () => {
		if (reordered()) signals.list++
		for (const [prop, was] of props) {
			const now = seen(prop)
			// What's in a class's instance can't be told, so it may have changed.
			if (Object.is(now, was) && !opaque(now)) continue
			props.set(prop, now)
			signals.props[prop] = (signals.props[prop] ?? 0) + 1
		}
	}
	let again = false
	/** A source may tell of a change and only then say it can be undone, or has loaded: looked at once more when it's done. */
	const later = () => {
		if (again) return
		again = true
		queueMicrotask(() => {
			again = false
			if (!listening) return
			held = null
			untrack(others)
		})
	}
	const wake = (change: SourceChange | undefined) => {
		const changes = change?.changes
		if (!changes?.length || change!.fields || changes.length > MANY || [...answers].some(([prop, read]) => own(prop) !== read)) return everything()
		signals.any++
		const cols = new Set<string>()
		for (const row of new Set([...changes.map((c) => c.row), ...(change!.rows ?? [])])) signals.rows[row] = (signals.rows[row] ?? 0) + 1
		for (const c of changes) for (const f of c.fields) cols.add(f)
		for (const f of cols) signals.columns[f] = (signals.columns[f] ?? 0) + 1
		if (change!.order || changes.some((c) => c.kind !== 'update')) signals.list++
		others()
		later()
	}
	const track = createSubscriber(() => {
		listening = true
		any = ++heard
		const stop = source.subscribe!((change?: SourceChange) => {
			heard++
			const rows = change?.changes ? change.changes.map((c) => c.row) : change?.rows
			if (rows?.length && named.size + rows.length < MANY) for (const row of rows) named.set(row, heard)
			else (any = heard), named.clear()
			untrack(() => wake(change))
		})
		return () => {
			listening = false
			stop?.()
			// Read again by whatever is still drawn, which begins to listen anew.
			untrack(everything)
		}
	})
	/** What listens, for every reader at once: whichever goes or is drawn again, it goes on for the others. */
	let subscribed: () => void
	$effect.root(() => {
		const on = $derived.by(() => (track(), true))
		subscribed = () => void ($effect.tracking() && on)
	})
	const bound = boundOn(source)
	const look = inPlace()

	let held: { from: readonly Field[]; heard: number; now: Field[]; byId: Map<string, Field> } | null = null
	const fields = () => {
		const from = source.fields
		if (!held || !listening || held.heard !== heard || held.from !== from) {
			const now = look(from)
			held = { from, heard, now, byId: held?.now === now ? held.byId : new Map(now.map((f) => [f.id, f])) }
		}
		return held
	}
	/** A property by its id, as they were at the last change: one read per value drawn. */
	const field = (id: string) => (held?.heard === heard ? held : fields()).byId.get(id)
	/** A property of the source as it's handed out. */
	const seen = (prop: PropertyKey): unknown => (prop === 'fields' ? fields().now : typeof own(prop) === 'function' ? own(prop) : look(own(prop)))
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
	/** The reads whose answers are looked over, each made once. `on`: what the read waits on. */
	const reads = new WeakMap<Read, Read>()
	const looked = (read: unknown, on: (...args: never[]) => void, over: (v: unknown, ...args: never[]) => unknown): unknown => {
		if (typeof read !== 'function') return read
		let b = reads.get(read as Read)
		if (b) return b
		b = (...args) => {
			if ($effect.tracking()) {
				subscribed()
				on(...args)
			}
			return over(read.apply(source, args), ...args)
		}
		reads.set(read as Read, b)
		return b
	}
	/** The source's reads by row and property, as they were: another in their place answers something else. */
	const answers = new Map<PropertyKey, unknown>()
	// (Svelte's state has no signal for a name every object has, as `constructor`.)
	const onRow = (row: string): void => void (row in Object.prototype ? signals.any : signals.rows[row])
	const onCell = (row: string, id: string): void => void (stored(field(id)) ? onRow(row) : signals.any)
	const onColumn = (id: string): void => void [signals.list, stored(field(id)) && !(id in Object.prototype) ? signals.columns[id] : signals.any]
	const onAny = (): void => void signals.any
	const onProp = (prop: PropertyKey, v: unknown) => {
		void signals.props[prop]
		if ($effect.tracking() && !Object.is(props.get(prop), v)) props.set(prop, props.has(prop) ? UNSURE : v)
	}
	const hides = (prop: PropertyKey) => {
		if (!adds || (prop !== 'addRow' && prop !== 'addRows')) return false
		void signals.all
		subscribed()
		onProp('can', seen('can'))
		return source.can.addRow === false
	}
	const byRow: Partial<Record<PropertyKey, (v: unknown) => unknown>> = {
		cell: (v) => looked(v, onCell as Read as () => void, cell as (v: unknown) => unknown),
		column: (v) => looked(v, onColumn as Read as () => void, (col) => col),
		body: (v) => looked(v, onRow as Read as () => void, page as (v: unknown, ...args: never[]) => unknown),
		previewBody: (v) => looked(v, onRow as Read as () => void, page as (v: unknown, ...args: never[]) => unknown),
	}
	return new Proxy(source, {
		get(target, prop) {
			// Read on the source itself (not the proxy), so its private fields and getters work.
			const v = Reflect.get(target, prop, target)
			const answer = typeof v === 'function' ? byRow[prop] : undefined
			if (answer) {
				if (answers.get(prop) !== v) answers.set(prop, v)
				return answer(v)
			}
			void signals.all
			subscribed()
			if (hides(prop)) return undefined
			if (prop === 'rows') {
				void signals.list
				if ($effect.tracking() && (!ids || reordered())) ids = { list: v as string[], held: (v as string[]).slice() }
				return v
			}
			if (prop === 'trashed' || prop === 'relationTargets') return looked(v, onAny, look)
			if (typeof v === 'function' && !CHANGES.has(prop)) {
				onAny()
				return bound(v)
			}
			const now = seen(prop)
			onProp(prop, now)
			return bound(now)
		},
		has: (target, prop) => !hides(prop) && Reflect.has(target, prop),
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
