/**
 * A DataSource over data kept in memory, with formulas, typed values that override them, and undo.
 * It's the reference adapter: an app's own (a spreadsheet's cells) follows the same rules.
 *
 * A row's `values` hold only what was typed; a key being there means typed (even `null`, an
 * explicit blank a formula doesn't fill). A field's formula is a template: `{Field name}` reads
 * another field of the same row.
 */
import type { Abilities, CellData, DataSource, Edit, Field, FieldType, FormulaRunner, RowChange, SourceChange, StepLink, TextEdit, TrashedRow, Value } from '../core/model'
import { sortOptions } from '../core/model'
import { setOwn } from '@parasolui/ui/merge-values'
import { untrack } from 'svelte'
import type { Hue } from '@parasolui/tokens/hues'
import { convertValue, valueForNow } from '../core/convert'
import { formatValue, TYPES, typeOf } from '../core/types'
import type { FieldKinds } from '../core/kinds'
import { isRich, joinRich, plainText, richText } from '../core/rich'
import { newId } from '../core/view'
import { isPicture, type PictureValue } from '../core/picture'
import { grown, grownFrom, handOut, objectsStand, positionsOf, QUIET, SURE, type Places } from '../core/columns'
import { heldIn, holdsStill, type Held } from '../core/held'
import { isState } from '../core/is-state.svelte'
import { sameList } from '../core/places'
import { carryList, changeBetween, changed, changeSince, runs, steadyVersion, versionOf, placesAfter, type Change, type Version } from '../core/changes'
import { clockKey } from '../core/clock'
import { lookupsOf, settingsCopies, settingsText } from '../core/settings.svelte'
import { rowsBetween, RowsThen, type RowsChange } from './rows-then'

export type MemoryRow = { id: string; values: Record<string, Value> }
/** Hears the rows a source is given from outside. Inside the package only. */
export const GIVEN = Symbol('given')

/** A deleted row: where it was, and when it was deleted (ms). */
export type TrashItem = { row: MemoryRow; at: number; deleted: number }

export type MemorySourceOptions = {
	kinds?: FieldKinds
	/** Runs formulas in the app's formula language (FormulaRunner). Left out, `{Field name}` templates. */
	formulas?: FormulaRunner
	/**
	 * Keep the rows as they are, not as deep Svelte state. Deep state makes a proxy for every
	 * row and its values and a signal for every value read, which a large list that's only read
	 * (thousands of rows, sorted and searched) pays for in memory and garbage collection. Raw rows are
	 * treated as never changing: the source's own methods replace a row rather than change it, and a
	 * value redraws when its row is replaced (one signal per row read, not one per value). Everything
	 * still works (editing, undo); the given rows are never written to. Left out, raw (since perf
	 * round two; it was deep state). `raw: false` gives deep state, for an app that changes rows in
	 * place (`data[0].values.n = 2`) and wants them to redraw, or that keeps a row object and expects
	 * it to change when the row is written (a raw row is replaced by a copy).
	 */
	raw?: boolean
	/** Who is making changes, for Created by and Last edited by (Field.auto). Can be set later (`source.user`). */
	user?: string
}

/** A field's values as last read: `ver` of its values, the rows they're in the order of, and for a formula the day it was worked out on. */
type Column = {
	rows: string[]
	epoch: number
	all: number
	formula: string | undefined
	type: string
	ver: number
	values: Value[]
	clock: string
	/** Rows written since the values were read, to be read again when the column is next asked for: most writes are to columns nothing asks for. Null when none was. */
	late: Set<string> | null
	/** For a formula that depends on nothing else: what it was worked out from. */
	from: Inputs | null
	/** Whether a view or an app has asked for it, not only a formula or a calculation here. */
	asked: boolean
}
/** What a formula's column was worked out from: the fields it reads, those that hold what's typed in them as their columns were, every field's settings (a name it reads by, an option's label), and the rows with a value typed over it. */
type Inputs = { reads: ReadonlySet<string>; cols: [string, Version][]; settings: readonly string[]; typed: ReadonlySet<string> }

const NO_ROWS: ReadonlySet<string> = new Set()

/** How many answers `cell` keeps for a field, twice over: more rows than any view draws at once. */
const TOLD = 500
/** How many answers it looks up in one turn: a view draws fewer. */
const BULK = 4000
/** An answer `cell` gave, and what the lists and objects in it held then: one changed in place since isn't the same. */
type Told = { cell: CellData; field: Field; clock: string; held: Held; formula: Held }
/** Whether an answer still says `d` (a list with nothing in it is made anew each time, and is the same). */
function sameAnswer({ cell, field, held, formula }: Told, d: CellData, f: Field): boolean {
	if (field !== f || cell.origin !== d.origin || cell.error !== d.error || !Object.is(cell.formula, d.formula)) return false
	if (Object.is(cell.value, d.value)) return holdsStill(d.value, held) && holdsStill(d.formula, formula)
	return d.origin === 'none' && Array.isArray(d.value) && !d.value.length && Array.isArray(cell.value) && !cell.value.length
}

/** What undo goes back to: every field and row, or (a move) only the rows' order, which is far cheaper. */
/** `gone`: rows that had arrived (`put`) and were deleted again by then. */
/** `then`: raw rows, as they're kept; the lists are made of it when asked for. */
type Snapshot = ({ fields: Field[]; readonly rows: MemoryRow[]; gone?: string[] } | { readonly order: string[] }) & { then?: RowsThen<MemoryRow> }
/** Raw rows at a step. `rows` and `order` are getters: a list of every row is only made for who reads it. */
const allThen = (fields: Field[], then: RowsThen<MemoryRow>, gone?: string[]): Snapshot => ({ fields, then, get rows() { return then.list() }, ...(gone ? { gone } : {}) })
const orderThen = (then: RowsThen<MemoryRow>): Snapshot => ({ then, get order() { return then.list().map((r) => r.id) } })
/** A step's rows as it shares them with the others. One an app kept as JSON and set again has them only in a list. */
const sharedBy = (s: Snapshot): RowsThen<MemoryRow> | undefined => (s.then instanceof RowsThen ? s.then : undefined)
/** `link`: steps in other sources it undoes and redoes with (transactAll). */
type Step = { label: string; before: Snapshot; link?: StepLink }

const HUES: Hue[] = ['blue', 'green', 'amber', 'violet', 'rose', 'teal', 'orange', 'indigo', 'pink', 'lime', 'sky', 'red', 'cyan', 'purple', 'yellow', 'brown', 'slate', 'gray']
const LIMIT = 200

const emptyOf = (f: Field): Value => (f.type === 'multi' ? [] : f.type === 'checkbox' ? false : null)
/** Whether two values say the same, looking into lists and plain objects. One object is never sure to: it may have been changed in place. */
function alike(a: unknown, b: unknown): boolean {
	if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return Object.is(a, b)
	if (a === b) return false
	const list = Array.isArray(a)
	if (list !== Array.isArray(b) || Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false
	if (list) return a.length === (b as unknown[]).length && a.every((v, i) => alike(v, (b as unknown[])[i]))
	if (Object.getPrototypeOf(a) !== Object.prototype) return false
	const [k, l] = [Object.keys(a), Object.keys(b)]
	return k.length === l.length && k.every((key, i) => key === l[i] && alike((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
}
/** Whether two rows hold the same values, whatever order they were given in. */
const sameValues = (a: Record<string, Value>, b: Record<string, Value>) => {
	const keys = Object.keys(b)
	return Object.keys(a).length === keys.length && keys.every((k) => Object.hasOwn(a, k) && (a[k] === b[k] || alike(a[k], b[k]) || same(a[k], b[k])))
}
const sameRow = (a: MemoryRow, b: MemoryRow) => a === b || a.id === b.id
/** Two stored values are the same (values are JSON: text, numbers, lists of ids). */
const same = (a: unknown, b: unknown) => a === b || JSON.stringify($state.snapshot(a)) === JSON.stringify(b)

/** Sets a row's page whatever its id: deep state doesn't list a key every object has (`constructor`) unless it was there from the start. */
export function setPage(source: { bodies: Record<string, unknown> }, row: string, doc: unknown): void {
	if (!(row in Object.prototype)) {
		source.bodies[row] = doc
		return
	}
	const next: Record<string, unknown> = {}
	for (const id of Object.keys(source.bodies)) setOwn(next, id, source.bodies[id])
	setOwn(next, row, doc)
	source.bodies = next
}

/** Whether a row was given a value for a field: a key it holds as undefined is one it wasn't. */
const isGiven = (values: MemoryRow['values'], field: string) => Object.hasOwn(values, field) && values[field] !== undefined

export class MemorySource implements DataSource {
	fields = $state<Field[]>([])
	/** Rows kept as raw objects rather than deep state (MemorySourceOptions.raw; raw unless asked for deep). */
	readonly raw: boolean
	#deep = $state<MemoryRow[]>([])
	/** Raw: the rows' signal, bumped with each other list of them. */
	#flat = $state(0)
	/** Wakes what reads the rows, and not who changes them: an app may from an effect of its own. */
	#tellRows() {
		untrack(() => this.#flat++)
	}
	get #data(): MemoryRow[] {
		if (!this.raw) return this.#deep
		void this.#flat
		return this.#now
	}
	set #data(rows: MemoryRow[]) {
		if (this.raw) {
			if (rows !== this.#list || this.#added.length) this.#tellRows()
			this.#added = []
			this.#list = rows
			this.#places = null
			// The source's own methods hand it arrays they made; `data =` (below) says when it's the caller's.
			this.#ownArray = true
		} else this.#deep = rows
		this.#lastSnap = null
	}
	/** Raw: `#data`, read without its signal. */
	get #now(): MemoryRow[] {
		if (this.#added.length) this.#putIn()
		return this.#list
	}
	#list: MemoryRow[] = []
	/**
	 * Raw: rows added since the rows were last read, each with its place among them all, in order. A
	 * paste or an import adds them one at a time in one step, and a list made for each was most of its work.
	 */
	#added: { at: number; row: MemoryRow }[] = []
	/** Raw: adds a row at a place, as `toSpliced` counts it (the end when there's none). */
	#addAt(row: MemoryRow, place: number | undefined) {
		const length = this.#list.length + this.#added.length
		const n = Math.trunc(place ?? length) || 0
		const at = n < 0 ? Math.max(0, length + n) : Math.min(n, length)
		let k = this.#added.length
		for (; k > 0 && this.#added[k - 1].at >= at; k--) this.#added[k - 1].at++
		this.#added.splice(k, 0, { at, row })
		this.#places = null
		this.#tellRows()
	}
	/** Raw: the list with the rows added put in. */
	#putIn() {
		const [was, added] = [this.#list, this.#added]
		this.#added = []
		const change: Change = { gone: [], came: added.map((a) => a.at) }
		let k = 0
		this.#list = carryList(was, change, was.length + added.length, () => added[k++].row)
		this.#ownArray = true
		this.#places = null
		if (this.#ids && this.#idsFrom === was && !this.#repeats && positionsOf(this.#ids).once) this.#carryIds(this.#ids, this.#list, change)
	}
	/**
	 * Whether nothing changes a row, or the list of them, in place: raw rows, unless some are the app's own
	 * Svelte state, which can change at any time. Only then is anything kept from what the rows say.
	 */
	#still = true
	/** Notes rows given from outside, and the list they came in. */
	#meet(rows: readonly MemoryRow[], list: unknown = rows) {
		if (this.#still && (!this.raw || isState(list) || rows.some((r) => isState(r) || isState(r.values)))) this.#still = false
	}
	/** Raw: whether `#list` is an array of the source's own, so #settle may put a row in place in it rather than copy it. */
	#ownArray = false
	/** Raw: each row's version, bumped when the row is replaced; a value's read depends on its row's (one signal per row read). */
	#versions = $state<Record<string, number>>({})
	/** Raw: the rows the step under way has copied to change (copy on write), by id; #settle puts them in. */
	#copies = new Map<string, MemoryRow>()
	/**
	 * Bumps when a row id may now name a different row object (new data from outside), or when what a
	 * formula reads elsewhere changed (`recalculate`), so every value is read again. A move, an added or a removed row keeps the objects and doesn't bump it:
	 * a value reads its row's own state, so one edit or one move redraws only what it touched.
	 */
	#epoch = $state(0)
	/**
	 * The rows. Setting it from outside counts as new rows (every value is read again).
	 *
	 * Read them, don't change them in place: a row or a value changed here (`data[0].values.n = 2`,
	 * a push onto a value's array) skips the change events and the undo steps, which reuse a row's
	 * last copy until one of the source's own methods (write, load, …) says the row changed. Change
	 * rows through those, or set `data` to new rows, which clears the undo steps: each holds every row
	 * as it was, and would put the old ones back over the new.
	 */
	get data() {
		const rows = this.#data
		if (this.raw) this.#lend(rows)
		return rows
	}
	set data(rows: MemoryRow[]) {
		this.#forget()
		// Rows of the caller's own: read afresh, whatever the ones before were.
		this.#idsFrom = null
		this.#repeats = false
		this.#still = this.raw
		untrack(() => this.#meet(rows))
		// The same list again was changed in place.
		if (this.raw && rows === this.#list) this.#tellRows()
		this.#data = rows
		this.#ownArray = false
		this.#then = this.#lent = null
		if (this.raw) this.#lend(rows)
		this.#snapCache.clear()
		this.#lastSnap = null
		if (this.raw) this.#versions = {}
		this.#epoch++
	}
	can: Abilities = { edit: true, moveRows: true, editFields: true, undo: true }
	/** Its data is Svelte state: views redraw only what a change touched. */
	readonly reactive = true
	/**
	 * Rows are still on their way (DataSource.loading): set it while the app adds them in parts with
	 * `put`, and clear it once the last part is in. The views draw what's in, stand-ins for the
	 * rest when `total` says how many, and say what they show is so far.
	 *
	 *   source.loading = true
	 *   source.total = 100_000
	 *   for await (const part of parts) source.put(part)
	 *   source.loading = false
	 *
	 * `@parasolui/views/load-rows` does this for a file of rows, parsing it off the main thread.
	 */
	loading = $state(false)
	/** While `loading`: how many rows there will be once every part is in, when the app knows (DataSource.total). */
	total = $state<number | null>(null)
	/** Why the rows stopped coming before they were all in, in a sentence (DataSource.error): the views show it. */
	error = $state<string | null>(null)
	// Raw: the steps are replaced whole, never changed in place, so their snapshots needn't be proxied.
	past = $state.raw<Step[]>([])
	future = $state.raw<Step[]>([])
	/** Each row's page (the editor's JSON). Kept out of the undo steps: the editor has its own history. */
	bodies = $state<Record<string, unknown>>({})
	/** The last step's label, for a toast ("Undid Paste 12 values"). */
	lastLabel = $state('')

	/**
	 * Every row's id, in order. The same array while the ids are the same (a value written, an undo
	 * that put the same rows back), so what reads it (every view's query) wakes only when rows are
	 * added, removed or moved.
	 */
	rows = $derived.by(() => this.#given(this.#idsOf(this.#data)))
	/** Whether there's a row of this id (DataSource.has), without going over them all. */
	has(id: string): boolean {
		void this.rows
		return untrack(() => this.#row(id)) !== undefined
	}
	/**
	 * A row by its id, looked up rather than searched for: `data`'s own object, so read it and don't
	 * change it in place. Read in a derived or an effect it wakes when that row's values change, or it
	 * comes or goes, and not for any other row.
	 */
	row(id: string): MemoryRow | undefined {
		void this.#epoch
		void this.#there[id]
		if (this.raw) void this.#versions[id]
		if ($effect.tracking()) this.#watched.add(id)
		return (this.raw ? this.#copies.get(id) : undefined) ?? this.#row(id)
	}
	/** Bumps as a row that `row` was asked for comes or goes. */
	#there = $state<Record<string, number>>({})
	#watched = new Set<string>()
	/** Raw: the ids as last handed out, and what they're a copy of: one somebody sorted or changed is made again. */
	#out: { ids: string[]; list: string[] } | null = null
	#given(ids: string[]): string[] {
		if (!this.raw) return ids
		const was = this.#out
		if (was?.ids === ids && sameList(was.list, ids)) return was.list
		return (this.#out = { ids, list: handOut(ids, was ?? undefined) }).list
	}
	/** The rows' ids. A few rows added, removed or moved since they were last read cost a look at each row, not every id again. */
	#idsOf(data: MemoryRow[]): string[] {
		const was = this.#ids
		const of = this.#idsFrom
		if (this.#still && was && of === data) return was
		// Rows added at the end (`put`): the ids before and the new ones, costing the new ones.
		const base = grownFrom(data)
		if (was && base && base === of) {
			const ids = was.slice()
			for (let i = base.length; i < data.length; i++) ids.push(data[i].id)
			this.#idsFrom = data
			this.#ids = grown(was, ids) as string[]
			this.#steady(this.#ids)
			return this.#ids
		}
		// Two rows of one id can't be told apart by it: then the rows are read afresh.
		if (this.#still && was && of && !positionsOf(was).once) this.#repeats = true
		const change = this.#still && was && of && !this.#repeats ? changeBetween(of, data, sameRow) : null
		if (was && change) return this.#carryIds(was, data, change)
		const ids = data.map((r) => r.id)
		this.#idsFrom = data
		if (was && was.length === ids.length && ids.every((id, i) => id === was[i])) return was
		// (Svelte state changed in place, or the places are none by now.)
		this.#places = null
		return (this.#ids = this.#steady(ids))
	}
	/** The rows' ids after a change to `was`: the same list when no row was added, removed or moved. */
	#carryIds(was: string[], data: MemoryRow[], change: Change): string[] {
		this.#idsFrom = data
		if (!change.gone.length && !change.came.length) return was
		const ids = carryList(was, change, data.length, (i) => data[i].id)
		// An id changed in place shows once the rows are others.
		const right = data.every((r, i) => r.id === ids[i])
		return (this.#ids = right ? changed(was, ids, change) : this.#steady(data.map((r) => r.id)))
	}
	/** Raw: says nothing changes this list in place, so what the views work out from it can be kept (core/changes). Deep rows can change with no new list. */
	#steady<T extends readonly unknown[]>(list: T): T {
		if (this.#still) versionOf(list)
		return list
	}
	/** Raw: the source's own list of ids, which nobody else has (`rows` is a copy). */
	#ids: string[] | null = null
	/** The data `#ids` was read from. */
	#idsFrom: MemoryRow[] | null = null
	/** Raw: each row's place by its id, made (or carried over from the rows before) when it's next asked for. */
	#places: Places | null = null
	/** Raw: whether two rows have had one id since the rows were last set. Then nothing is worked out from what changed. */
	#repeats = false
	#placesNow(): Places {
		if (this.#places) return this.#places
		const at = positionsOf(this.#idsOf(this.#now))
		if (!at.once) {
			this.#repeats = true
			this.#pos = new Map(this.#now.map((r, i) => [r.id, i]))
		}
		this.#unique = at.once
		return (this.#places = at)
	}
	/** Where a row is in the data (the last, should two have its id). */
	#placeOf(id: string): number | undefined {
		if (!this.raw) return (this.#byId(), this.#pos.get(id))
		const at = this.#places ?? this.#placesNow()
		if (!this.#unique) return this.#pos.get(id)
		const i = at.get(id)
		const now = this.#now
		if (i === undefined ? this.#ids!.length === now.length : now[i]?.id === id) return i
		this.#anew()
		const again = this.#placesNow()
		return this.#unique ? again.get(id) : this.#pos.get(id)
	}
	/** Raw: the app changed the list in place (sorted it, took a row out): every id and place is worked out again. */
	#anew() {
		this.#ids = this.#idsFrom = this.#places = this.#then = null
		this.#repeats = false
	}
	/** Raw: the list while the app has it too (it gave it, or read `data`), and the rows that were in it. */
	#lent: { list: MemoryRow[]; held: MemoryRow[] } | null = null
	#lend(list: MemoryRow[]) {
		// (One that is Svelte state tells what reads it itself.)
		if (this.#lent?.list !== list) this.#lent = isState(list) ? null : { list, held: list.slice() }
	}
	/**
	 * Raw: before a step, or rows from outside, makes sure the list is as it was. An app shouldn't change it in place, but
	 * where one did a row must never get another's values for it.
	 */
	#sound() {
		if (!this.raw || this.#depth || this.#copies.size) return
		const now = this.#now
		if (this.#ids && isState(now)) this.#idsOf(now)
		if (this.#lent?.list !== now || sameList(this.#lent.held, now)) return
		this.#lent.held = now.slice()
		this.#anew()
		this.#columns.clear()
		this.#tellRows()
		untrack(() => this.#epoch++)
	}
	/** Raw: whether each id is there once, by `#places`. */
	#unique = true
	/** The row with this id. */
	#row(id: string): MemoryRow | undefined {
		if (!this.raw) return this.#byId().get(id)
		const i = this.#placeOf(id)
		return i === undefined ? undefined : this.#now[i]
	}
	/**
	 * Deep rows by id, made again only when the rows are (a new array, or one that grew or shrank in
	 * place). Plain, not a $derived: a $derived read with untrack, as every value's read does, has
	 * nothing reading it and was worked out afresh on each read, so a sort or a filter cost rows × rows.
	 */
	#index = new Map<string, MemoryRow>()
	/** Each row's place in the data: for deep rows, and for raw ones when an id repeats. */
	#pos = new Map<string, number>()
	#indexOf: MemoryRow[] | null = null
	#indexLength = -1
	#byId(): Map<string, MemoryRow> {
		const data = untrack(() => this.#data)
		const length = untrack(() => data.length)
		if (data !== this.#indexOf || length !== this.#indexLength) {
			const index = new Map<string, MemoryRow>()
			const pos = new Map<string, number>()
			untrack(() => {
				for (let i = 0; i < data.length; i++) {
					const r = data[i]
					index.set(r.id, r)
					pos.set(r.id, i)
				}
			})
			this.#index = index
			this.#pos = pos
			this.#indexOf = data
			this.#indexLength = length
		}
		return this.#index
	}
	/** Whether any property's values can change with no value written (a formula's, a relation's names, a kind's text): what `recalculate` names. */
	#outside = $derived(this.fields.some((f) => f.formula !== undefined || f.type === 'ref' || f.kind !== undefined))
	get #fieldByName(): Map<string, Field> {
		return lookupsOf(this.fields).byName()
	}
	get #fieldById(): Map<string, Field> {
		return lookupsOf(this.fields).byId()
	}

	/**
	 * The app's field kinds (core/kinds): what each `Field.kind` does differently from its stored
	 * type. Typed and pasted text, formulas and a retyped field's values are read through it. Set it
	 * here or with the constructor's `kinds`, before the source is drawn.
	 */
	kinds?: FieldKinds

	/** What a photo says about itself that goes before it's kept (its location, unless set): `DataSource.pictureMetadata`. */
	pictureMetadata?: 'location' | 'all' | 'keep'

	constructor(fields: Field[], rows: MemoryRow[] = [], options: MemorySourceOptions = {}) {
		this.raw = options.raw ?? true
		this.fields = fields
		this.data = rows
		this.kinds = options.kinds
		this.formulas = options.formulas
		this.user = options.user
	}

	/** Fills auto properties (DataSource.stamps): numbers new rows and stamps when and by whom rows were added and changed. */
	readonly stamps = true
	/** Who is making changes, for Created by and Last edited by (MemorySourceOptions.user). */
	user = $state<string | undefined>()
	/** The highest number each ID property has given, so an undone add doesn't give its number again. */
	#issued = new Map<string, number>()
	/** The next number of an ID property, taken. */
	#takeId(f: Field): number {
		const n = Math.max(f.idNext ?? 1, (this.#issued.get(f.id) ?? 0) + 1)
		this.#issued.set(f.id, n)
		f.idNext = n + 1
		return n
	}
	/** A new row's auto values: its number in each ID property, and now and the user in the rest. */
	#stampNew(): Record<string, Value> {
		const at = new Date().toISOString()
		const values: Record<string, Value> = {}
		for (const f of this.fields) {
			if (f.auto === 'id') values[f.id] = this.#takeId(f)
			else if (f.auto === 'created' || f.auto === 'edited') values[f.id] = at
			else if ((f.auto === 'created-by' || f.auto === 'edited-by') && this.user) values[f.id] = this.user
		}
		return values
	}
	/** The Last edited time and by properties, stamped when a row's other values change. */
	#editStamps = () => lookupsOf(this.fields).stamped()

	/** The app's formula language (MemorySourceOptions.formulas); undefined: `{Field name}` templates. */
	formulas?: FormulaRunner

	#listeners = new Set<(change: SourceChange) => void>()
	subscribe(listener: (change: SourceChange) => void): () => void {
		this.#listeners.add(listener)
		return () => void this.#listeners.delete(listener)
	}
	/** What the step under way changed, row by row, for the next change event (SourceChange.changes). */
	#pending = new Map<string, { kind: RowChange['kind']; fields: Set<string>; body?: boolean }>()
	#fieldsChanged = false
	#moved = false
	/** Notes a change to a row: an add then a remove in one step is nothing; an add or remove outranks an update. */
	#touch(row: string, kind: RowChange['kind'], field?: string) {
		this.#snapCache.delete(row)
		if (kind === 'update') !this.raw && this.#snapDirty.add(row)
		else this.#lastSnap = null
		const p = this.#pending.get(row)
		if (kind === 'remove') {
			if (p?.kind === 'add') this.#pending.delete(row)
			else this.#pending.set(row, { kind, fields: new Set() })
			return
		}
		let q = p
		if (!q || kind === 'add') this.#pending.set(row, (q = { kind, fields: new Set() }))
		else if (q.kind === 'remove') return
		if (field !== undefined) q.fields.add(field)
	}
	/** Notes a stored value written, if it differs from what was there. `stamp` false: the row brings its own Last edited time. */
	#set(r: MemoryRow, field: string, value: Value, stamp = true) {
		if (this.raw) r = this.#copies.get(r.id) ?? r
		if (Object.hasOwn(r.values, field) && same(r.values[field], value)) return
		const own = this.#own(r)
		own.values[field] = value
		this.#touch(r.id, 'update', field)
		if (stamp && !this.#fieldById.get(field)?.auto) this.#stampEdit(own)
	}
	/** Stamps a row's Last edited time and by: one of its values, or its page, changed. */
	#stampEdit(r: MemoryRow) {
		if (!this.#editStamps().length) return
		const own = this.#own(r)
		const at = new Date().toISOString()
		for (const f of this.#editStamps()) {
			const v = f.auto === 'edited' ? at : this.user
			if (v === undefined) continue
			own.values[f.id] = v
			this.#touch(r.id, 'update', f.id)
		}
	}
	#unset(r: MemoryRow, field: string) {
		if (this.raw) r = this.#copies.get(r.id) ?? r
		if (!Object.hasOwn(r.values, field)) return
		delete this.#own(r).values[field]
		this.#touch(r.id, 'update', field)
	}
	/** The row to write to: itself, or in a raw source this step's copy of it (the rows are never changed). */
	#own(r: MemoryRow): MemoryRow {
		if (!this.raw) return r
		let c = this.#copies.get(r.id)
		if (!c) this.#copies.set(r.id, (c = { id: r.id, values: { ...r.values } }))
		return c
	}
	/** Raw: puts the rows this step copied in place of the old ones, and redraws their values. */
	#settle() {
		if (!this.#copies.size) return
		const copies = this.#copies
		this.#copies = new Map()
		// Each copy goes into its row's place, in an array of the source's own: the ids don't change, so
		// nothing that reads the rows' order (`rows`, every query) wakes for a value; each row's own
		// version (#bump) redraws its values. The undo steps keep copies of the array, never this one.
		const places = this.#placesNow()
		const was = this.#now
		if (!this.#ownArray) {
			// The same ids in the same places, in an array that can be written to.
			this.#list = this.#idsFrom = was.slice()
			this.#tellRows()
			this.#ownArray = true
			this.#places = places
		}
		const before = this.#then?.of === was ? this.#then.rows : null
		const at: number[] = []
		for (const [id, c] of copies) {
			const i = this.#placeOf(id)
			if (i === undefined) continue
			at.push(i)
			this.#now[i] = c
			if (this.#lent?.list === this.#list) this.#lent.held[i] = c
		}
		at.sort((a, b) => a - b)
		this.#then = before && { of: this.#now, rows: before.with({ gone: at, came: at }, this.#now) }
		for (const id of copies.keys()) this.#bump(id)
	}
	#bump(id: string) {
		this.#versions[id] = (untrack(() => this.#versions[id]) ?? 0) + 1
	}
	#emit(change: SourceChange = {}) {
		this.#settle()
		const changes: RowChange[] = [...this.#pending].map(([row, p]) => ({ row, kind: p.kind, fields: [...p.fields], ...(p.body ? { body: true } : {}) }))
		const full: SourceChange = { ...change, changes }
		// A field change may have rewritten values in any row (a retype, a removed option).
		if (this.#fieldsChanged) (this.#snapCache.clear(), (this.#lastSnap = null))
		if (this.#fieldsChanged) full.fields = true
		if (this.#moved) full.order = true
		this.#patchColumns(changes, this.#fieldsChanged)
		if (this.#watched.size) for (const { row, kind } of changes) if (kind !== 'update' && this.#watched.has(row)) this.#there[row] = (untrack(() => this.#there[row]) ?? 0) + 1
		this.#pending.clear()
		this.#fieldsChanged = this.#moved = false
		for (const l of this.#listeners) l(full)
	}

	/** What hears the rows given from outside, before they're in: `load`, `refresh` and `put` tell of no change where a row says what's here already. */
	readonly [GIVEN] = new Set<(rows: readonly MemoryRow[]) => void>()

	/**
	 * Takes new data from outside (the file changed on disk): not an undo step, and it clears the
	 * undo history, whose snapshots would put the old data back.
	 */
	load(rows: MemoryRow[], fields?: Field[]) {
		for (const hear of this[GIVEN]) hear(rows)
		this.#sound()
		const before = untrack(() => this.#data)
		// (The same list, changed in place, says nothing of what it was.)
		const ids = rows !== before && this.#still && this.#placesNow().once && !this.#repeats && !this.#copies.size ? this.#idsOf(before) : null
		const found = ids && changeBetween(before, rows, sameRow)
		// Not when two of the new rows have one id: at least one of them is among those that came.
		const left = new Set(found?.gone.map((i) => before[i].id))
		const came = new Set(found?.came.map((i) => rows[i].id))
		const change = found && came.size === found.came.length && ![...came].some((id) => this.#row(id) && !left.has(id)) ? found : null
		this.#noteRows(before, rows, change)
		/** The rows that may say something else than before. One given again as the same object may have been changed in place. */
		const other: string[] = []
		const given = new Map<string, string[]>()
		for (const r of rows) {
			const old = this.#row(r.id)
			if (!old) continue
			if (change && old !== r && alike(old, r)) {
				// It says the same, in lists and objects of its own: those are the ones in use now.
				for (const k in r.values) {
					const v = r.values[k]
					if (typeof v === 'object' && v !== null && v !== old.values[k]) (given.get(k) ?? given.set(k, []).get(k)!).push(r.id)
				}
				continue
			}
			other.push(r.id)
			if (old === r) continue
			for (const k of new Set([...Object.keys(old.values), ...Object.keys(r.values)]))
				if (Object.hasOwn(old.values, k) !== Object.hasOwn(r.values, k) || !same(old.values[k], r.values[k])) this.#touch(r.id, 'update', k)
		}
		const epoch = untrack(() => this.#epoch)
		// The columns that say what the rows before hold, for the rows that are the same.
		const sure = new Set(change && !fields ? [...this.#columns.keys()].filter((id) => untrack(() => { const f = this.#fieldById.get(id); return f && this.#sureOf(f, null) })) : [])
		if (fields) this.fields = fields
		this.data = rows
		if (change && this.#still) {
			this.#carryIds(ids!, rows, change)
			if (!fields) this.#carryColumns(epoch, other, given, sure)
		}
		this.#forget()
		this.#emit({ outside: true, fields: !!fields })
	}
	/**
	 * Makes the source these rows, from outside: what a folder, a server or a calculation says now.
	 * It ends as `load` does, but only what differs changes: a row that says the same keeps its object
	 * and isn't drawn again, and one change event names the rows that did (`outside`, as `put`'s). When
	 * nothing differs there's no event and the undo steps stay; rows only added at the end leave them
	 * too. A row that isn't among them goes, with its page.
	 *
	 * The object the source has already, given again, is taken as it was: give a changed row as a new one.
	 */
	refresh(rows: MemoryRow[], fields?: Field[]) {
		for (const hear of this[GIVEN]) hear(rows)
		this.#settle()
		this.#sound()
		const before = untrack(() => this.#data)
		if (rows === before) return this.load(rows, fields)
		const ids = new Set(rows.map((r) => r.id))
		// Rows that share an id can't be told apart by it, and changed properties draw every value anyway.
		if (ids.size !== rows.length || new Set(untrack(() => this.rows)).size !== before.length || (fields && !untrack(() => alike(this.fields, fields)))) return this.load(rows, fields)
		const now = rows.map((r) => this.#row(r.id) ?? r)
		const other = untrack(() => rows.filter((r, i) => now[i] !== r && !sameValues(now[i].values, r.values)))
		const placed = untrack(() => now.length >= before.length && before.every((r, i) => r === now[i]))
		if (placed && !other.length && now.length === before.length) return
		if (!placed || now.length > before.length) {
			this.#noteRows(before, now, this.raw ? changeBetween(before, now, sameRow) : null)
			untrack(() => this.#meet(now, null))
			this.#data = now
			const was = new Set(before.map((r) => r.id))
			const gone = before.filter((r) => !ids.has(r.id))
			for (const r of gone) delete this.bodies[r.id]
			// What asked for a row that wasn't there, or shows one that's gone, is told as `load` tells everything.
			const others = [...gone, ...now.filter((r) => !was.has(r.id))]
			if (this.raw) for (const r of others) this.#bump(r.id)
			else if (others.length) this.#epoch = untrack(() => this.#epoch) + 1
		}
		for (const r of other) {
			const old = this.#row(r.id)!
			for (const k of Object.keys(old.values)) if (!Object.hasOwn(r.values, k)) this.#unset(old, k)
			for (const [k, v] of Object.entries(r.values)) this.#set(old, k, v, false)
		}
		// Rows only added at the end are ones an undo leaves be, as `put` has them.
		if (placed && !other.length) for (const r of now.slice(before.length)) this.#arrived.add(r.id)
		else this.#forget()
		this.#emit({ outside: true })
	}

	/**
	 * Takes rows from outside without reloading the rest: a saved document, an uploaded file,
	 * the next page of a list. A row whose id is there takes these values, and only the values that
	 * differ count as changed (and redraw); a new row is added at `at` (else last), in the order given.
	 * One change event, with `outside` and only these rows in its `changes`. Like `load`, it's not an
	 * undo step. Rows only added at the end (a part of a load) keep the undo history, whose steps
	 * leave them be; changed values clear it, as its snapshots would put the old values back.
	 * A row that has a Last edited time or by keeps it; one with neither is stamped as an edit is.
	 */
	put(rows: MemoryRow | MemoryRow[], options: { at?: number } = {}) {
		const list = Array.isArray(rows) ? rows : [rows]
		if (!list.length) return
		for (const hear of this[GIVEN]) hear(list)
		this.#sound()
		const added: MemoryRow[] = []
		const adding = new Map<string, MemoryRow>()
		let edited = false
		for (const r of list) {
			const old = this.#row(r.id)
			if (old) edited = true
			if (!old) {
				// The same new id twice: the later one wins.
				if (!adding.has(r.id)) added.push(r)
				adding.set(r.id, r)
				continue
			}
			for (const k of Object.keys(old.values)) if (!Object.hasOwn(r.values, k)) this.#unset(old, k)
			// One that says when or by whom it was last edited keeps that, as a new row does.
			const stamp = !this.#editStamps().some((f) => Object.hasOwn(r.values, f.id))
			for (const [k, v] of Object.entries(r.values)) this.#set(old, k, v, stamp)
		}
		if (added.length) {
			const fresh = added.map((r) => adding.get(r.id)!)
			untrack(() => this.#meet(fresh))
			for (const r of fresh) {
				this.#snapCache.delete(r.id)
				// New to the source: an add with the fields it was given (what #touch would note, a row at a time).
				if (!this.#pending.has(r.id)) this.#pending.set(r.id, { kind: 'add', fields: new Set(Object.keys(r.values)) })
				else {
					this.#touch(r.id, 'add')
					for (const k of Object.keys(r.values)) this.#touch(r.id, 'update', k)
				}
			}
			this.#lastSnap = null
			const data = untrack(() => this.#data)
			const at = Math.max(0, Math.min(options.at ?? data.length, data.length))
			const last = at === data.length
			if (last && this.raw && this.loading) this.#append(data, fresh)
			else this.#data = data.slice(0, at).concat(fresh, data.slice(at))
			if (last && !edited) for (const r of fresh) this.#arrived.add(r.id)
			else edited = true
		}
		if (edited) this.#forget()
		this.#emit({ outside: true })
	}

	/**
	 * Has every formula worked out again, for a formula (or a field kind) that reads something outside the
	 * source: rows of another source, a clock, a rate. Call it when that changes. The rows and the undo
	 * steps stay, and there's no change event, as nothing that's saved changed.
	 *
	 *   $effect(() => {
	 *     void rates.current
	 *     source.recalculate()
	 *   })
	 *
	 * `only` says where it's read, so the rest isn't worked out again: `fields`, the ids of the properties
	 * whose formula (or kind) reads it (those that read one of these follow by themselves), and `rows`, the
	 * ids of the rows in which its value changed. What isn't named keeps the value it had.
	 *
	 *   source.recalculate({ fields: ['total'], rows: orders.of(rates.changed) })
	 */
	recalculate(only: { fields?: readonly string[]; rows?: readonly string[] } = {}) {
		const { fields, rows } = only
		// Read without tracking, so an effect that calls this doesn't run again for it.
		untrack((): void => {
			// Deep rows have no signal of their own, and a step under way keeps no columns.
			if (!this.#still || (!fields && !rows) || this.#copies.size) {
				this.#epoch++
				return
			}
			if (rows) for (const id of rows) this.#bump(id)
			else for (const f of fields!) this.#again[f] = (this.#again[f] ?? 0) + 1
			const any = (this.#colVer['\u0000'] ?? 0) + 1
			for (const f of this.fields) {
				const c = this.#columns.get(f.id)
				if (!f.formula && f.kind === undefined && f.type !== 'ref') continue
				const hit = !fields || fields.includes(f.id) || (!!f.formula && (!c?.from || fields.some((id) => c.from!.reads.has(id))))
				const ver = f.formula ? any : (this.#colVer[f.id] ?? 0) + (hit ? 1 : 0)
				if (c && c.ver === (this.#colVer[f.formula ? '\u0000' : f.id] ?? 0)) {
					if (!hit) c.ver = ver
					else if (rows) this.#noteLate(f.id, c, true, rows, ver)
					else this.#columns.delete(f.id)
				}
				if (!f.formula && hit) this.#colVer[f.id] = ver
			}
			this.#colVer['\u0000'] = any
		})
	}
	/** Bumps for a property that `recalculate` names: its values, and those of formulas that read it, are worked out again. */
	#again = $state<Record<string, number>>({})

	/** Rows `put` added at the end since the undo history was last cleared: an undo or redo keeps them. */
	#arrived = new Set<string>()
	/** The arrived rows that have been deleted, now or by an undone step: `Snapshot.gone` says which were gone at a step. */
	#left = new Set<string>()
	#forget() {
		this.past = []
		this.future = []
		this.#arrived.clear()
		this.#left.clear()
	}
	/** A step's rows, and after them the rows that arrived since (`#arrived`), which the step knew nothing of (but not the ones it had deleted). */
	#withArrived(rows: MemoryRow[], gone: string[] = []): MemoryRow[] {
		if (!this.#arrived.size) return rows
		const there = new Set([...rows.map((r) => r.id), ...gone])
		const extra = untrack(() => this.#data).filter((r) => this.#arrived.has(r.id) && !there.has(r.id))
		return extra.length ? rows.concat(extra) : rows
	}
	/** Raw: the rows `#withArrived` adds to a step's (`rows`), told from what changed since it. */
	#arrivedSince(rows: MemoryRow[], change: RowsChange, gone: string[] = []): MemoryRow[] {
		if (!this.#arrived.size) return []
		const there = new Set([...change.gone.map((i) => rows[i].id), ...gone])
		return change.came.map((i) => this.#now[i]).filter((r) => this.#arrived.has(r.id) && !there.has(r.id))
	}

	/**
	 * Raw, while loading: rows added after the last one (a part of a load). The rows' ids, the index by id and each
	 * column carry over what they had and add the new rows (`grown`), so a part costs its own rows,
	 * not the whole source.
	 */
	#append(data: MemoryRow[], fresh: MemoryRow[]) {
		// Read now, so the ids of the rows before are there to add to.
		this.#idsOf(data)
		this.#data = grown(data, data.concat(fresh)) as MemoryRow[]
	}

	/**
	 * Takes rows away from outside without reloading the rest, the counterpart of `put`: a document
	 * deleted in the app or on the server. The other rows keep their objects and don't redraw. One
	 * change event, with `outside` and only these rows (as removes) in its `changes`; ids it doesn't
	 * have are skipped, and none it has sends nothing. Like `put`, it's not an undo step and it clears
	 * the undo history, whose snapshots would put the rows back. (`removeRows` is the undo step.)
	 */
	drop(ids: string | string[]) {
		this.#sound()
		const list = new Set(Array.isArray(ids) ? ids : [ids])
		const data = untrack(() => this.#data)
		const out = this.#placesOf(list)
		if (!out.length) return
		for (const i of out) this.#touch(data[i].id, 'remove')
		for (const id of list) this.#copies.delete(id)
		this.#data = this.#without(data, out)
		for (const id of list) delete this.bodies[id]
		this.#forget()
		this.#emit({ outside: true })
	}

	/** The places of the rows with these ids, in order. */
	#placesOf(ids: ReadonlySet<string>): number[] {
		if (!this.#still || !this.#placesNow().once) return untrack(() => this.#data.flatMap((r, i) => (ids.has(r.id) ? [i] : [])))
		const out: number[] = []
		for (const id of ids) {
			const i = this.#placeOf(id)
			if (i !== undefined) out.push(i)
		}
		return out.sort((a, b) => a - b)
	}
	/** The rows without those at `out`. */
	#without(data: MemoryRow[], out: number[]): MemoryRow[] {
		if (this.raw) return carryList(data, { gone: out, came: [] }, data.length - out.length, () => null as never)
		const gone = new Set(out)
		return data.filter((_, i) => !gone.has(i))
	}
	/** Raw: the rows now as a step keeps them, carried over from when they were last asked for. */
	#then: { of: MemoryRow[]; rows: RowsThen<MemoryRow> } | null = null
	#rowsThen(): RowsThen<MemoryRow> {
		const was = this.#then
		const now = this.#now
		if (this.#still && was?.of === now && was.rows.length === now.length) return was.rows
		const change = this.#still && was && was.of !== now ? changeBetween(was.of, now, (a, b) => a === b) : null
		const rows = change ? was!.rows.with(change, now) : RowsThen.of(now)
		this.#then = { of: now, rows }
		return rows
	}
	/** Raw: what changed between two states of the rows, when it's little and each row has an id of its own. */
	#between(before: RowsThen<MemoryRow>, after: RowsThen<MemoryRow>): RowsChange | null {
		return !this.#still || !this.#placesNow().once || this.#repeats ? null : rowsBetween(before, after)
	}
	/** Raw: a step's rows in full. One the app made itself has only its list. */
	#thenOf = (s: Snapshot): RowsThen<MemoryRow> => sharedBy(s) ?? RowsThen.of('order' in s ? [] : s.rows)

	/** Notes the rows `after` adds (with their values) and removes, and whether the rest moved (new data, an undo). */
	#noteRows(before: MemoryRow[], after: MemoryRow[], change: Change | null = null) {
		const add = (r: MemoryRow) => {
			this.#touch(r.id, 'add')
			for (const k of Object.keys(r.values)) this.#touch(r.id, 'update', k)
		}
		if (change) {
			// A row in both lists of a change moved, unless the same number of the rest are before it.
			const { gone, came } = change
			const was = new Set(gone.map((i) => before[i].id))
			const now = new Set(came.map((i) => after[i].id))
			for (const i of gone) if (!now.has(before[i].id)) this.#touch(before[i].id, 'remove')
			for (const i of came) if (!was.has(after[i].id)) add(after[i])
			const kept = (rows: MemoryRow[], at: readonly number[], other: Set<string>) => at.flatMap((i, k) => (other.has(rows[i].id) ? [`${i - k} ${rows[i].id}`] : []))
			if (kept(before, gone, now).join('\n') !== kept(after, came, was).join('\n')) this.#moved = true
			return
		}
		const was = new Set(before.map((r) => r.id))
		const now = new Set(after.map((r) => r.id))
		for (const r of before) if (!now.has(r.id)) this.#touch(r.id, 'remove')
		for (const r of after) if (!was.has(r.id)) add(r)
		const kept = (rows: MemoryRow[], other: Set<string>) => rows.flatMap((r) => (other.has(r.id) ? [r.id] : []))
		if (kept(before, now).join('\n') !== kept(after, was).join('\n')) this.#moved = true
	}

	body(row: string) {
		// (`constructor` is an id as any other, not what every object has.)
		return row in Object.prototype && !Object.hasOwn(this.bodies, row) ? null : (this.bodies[row] ?? null)
	}
	/** Keeps a row's page. `outside`: it's being loaded, not typed, so the row's Last edited time stays. */
	setBody(row: string, doc: unknown, options: { outside?: boolean } = {}) {
		if (doc == null) delete this.bodies[row]
		else setPage(this, row, doc)
		this.#touch(row, 'update')
		// Typing in a row's page edits the row, as a value does.
		const r = this.#row(row)
		if (r && !options.outside) this.#stampEdit(r)
		const p = this.#pending.get(row)
		if (p) p.body = true
		// Inside a step, it goes out with the step's own change.
		if (!this.#depth) this.#emit({ rows: [row], step: 'none', ...(options.outside ? { outside: true } : {}) })
	}
	/**
	 * A picture for an image field, kept in the row as a data URL (memory holds everything; a
	 * source over files or a server would store the file and keep its URL). A `Picture` is kept as it
	 * is (its framing and credit). `null` takes it away. One undo step.
	 */
	async putImage(row: string, field: string, file: Blob | PictureValue | null) {
		const name = this.#fieldById.get(field)?.name ?? 'picture'
		if (!file) return this.write([{ row, field, revert: true }], `Remove ${name}`)
		// A picture from a source (or reframed) is kept whole; one that is only an address stays a URL.
		if (!(file instanceof Blob)) {
			const only = Object.keys(file).every((k) => k === 'src')
			const v = this.cell(row, field).value
			const was = isPicture(v) ? v : typeof v === 'string' ? { src: v } : null
			return this.write([{ row, field, value: only ? file.src : file }], `${was?.src === file.src ? 'Reposition' : 'Change'} ${name}`)
		}
		const value = await new Promise<string>((done, fail) => {
			const reader = new FileReader()
			reader.onload = () => done(String(reader.result))
			reader.onerror = () => fail(reader.error)
			reader.readAsDataURL(file)
		})
		this.write([{ row, field, value }], `Change ${name}`)
	}

	get canUndo() {
		return this.past.length > 0
	}
	get canRedo() {
		return this.future.length > 0
	}

	cell(row: string, field: string): CellData {
		// The index changes on every move; a value only cares about its own row (and #epoch).
		void this.#epoch
		const r = (this.#copies.size && this.raw ? this.#copies.get(row) : undefined) ?? this.#row(row)
		const f = this.#fieldById.get(field)
		// Raw: the value is read again when its row is replaced, not on every other change.
		if (this.raw) void this.#versions[row]
		if ($effect.tracking() && this.#outside) void this.#again[field]
		if (!r || !f) return { value: null, origin: 'none' }
		const ran = f.formula ? this.#runFull(r, f, 0) : undefined
		const formula = ran?.value
		if (isGiven(r.values, field)) return this.#answer(row, f, { value: r.values[field], origin: 'typed', ...(formula !== undefined ? { formula } : {}) })
		if (ran) return this.#answer(row, f, { value: ran.value, origin: 'formula', ...(ran.error ? { error: ran.error } : {}) })
		return this.#answer(row, f, { value: emptyOf(f), origin: 'none' })
	}
	/**
	 * Raw: `cell`'s last answers, by field and row, so a value that's the same is the same object, and
	 * writing one value in a row doesn't draw the others again. Each is still worked out and compared,
	 * so none can be out of date. The rows asked lately (`now`), and those before them (`old`).
	 */
	#told = new Map<string, { now: Map<string, Told>; old: Map<string, Told> | null }>()
	/** How many answers were asked for in this turn: past BULK it's an app going over every row, not a view drawing some. */
	#asked = 0
	/** The day and time zone this turn: a date can read otherwise under another. */
	#clock = ''
	/** `d`, or the last answer for the value when `d` says the same. */
	#answer(row: string, f: Field, d: CellData): CellData {
		// A ref's names and a kind's text can change with the value the same: those are drawn again, as ever.
		if (!$effect.tracking() || !this.#still || this.#asked > BULK || f.type === 'ref' || f.kind !== undefined || this.#copies.size) return d
		if (!this.#asked++) {
			this.#clock = clockKey()
			queueMicrotask(() => (this.#asked = 0))
		}
		let told = this.#told.get(f.id)
		if (!told) this.#told.set(f.id, (told = { now: new Map(), old: null }))
		const lately = told.now.get(row)
		const was = lately ?? told.old?.get(row)
		const same = was && was.clock === this.#clock && sameAnswer(was, d, f)
		if (same && lately) return was.cell
		if (!lately && told.now.size >= TOLD) {
			told.old = told.now
			told.now = new Map()
		}
		told.now.set(row, same ? was : { cell: d, field: f, clock: this.#clock, held: heldIn(d.value), formula: heldIn(d.formula) })
		return same ? was.cell : d
	}

	/**
	 * Each field's values in every row, in `rows`' order (DataSource.column), kept between reads: made
	 * again when the rows are (added, removed, moved, new data) or the field changes, and when a
	 * value is written only that value changes (in a copy, so a column read before still says what was there).
	 */
	#columns = new Map<string, Column>()
	/** Bumps for a field when a value of it is written (in any row); `'\u0000'` for any value at all (what a formula reads). */
	#colVer = $state<Record<string, number>>({})
	/** Bumps when a field changes (a formula, a retype, options): every column is made again. */
	#colAll = $state(0)

	column(field: string): readonly Value[] {
		return this.#columnOf(field, true)
	}
	/**
	 * Whether what's read here is what an app reads by this name: not where it put its own over it, in a class
	 * of its own (a column worked out from another source), on the source, or in a wrapper (`asked`) around it.
	 */
	#speaksFor(asked: object, name: 'cell' | 'column'): boolean {
		if (asked !== this) return false
		for (let o: object = this; o !== MemorySource.prototype; o = Object.getPrototypeOf(o)) if (Object.hasOwn(o, name) || Object.hasOwn(o, 'rows')) return false
		return true
	}
	[QUIET](field: string, how: 'heard' | 'unheard' | 'held', asked: object): readonly Value[] | null | undefined {
		if (!this.#speaksFor(asked, 'column')) return undefined
		return how === 'heard' ? this.#columnOf(field) : untrack(() => (how === 'held' ? this.#columnOf(field, false, true) : this.#columnOf(field)))
	}
	#columnOf(field: string, asked?: boolean): readonly Value[]
	#columnOf(field: string, asked: boolean, held: true): readonly Value[] | null
	#columnOf(field: string, asked = false, held = false): readonly Value[] | null {
		const rows = this.rows
		const epoch = this.#epoch
		const all = this.#colAll
		const f = this.#fieldById.get(field)
		if (!f) return rows.map((): Value => null)
		const formula = f.formula
		const type = f.type
		// A formula reads the row's other values, so any written value can change it.
		const ver = (formula ? this.#colVer['\u0000'] : this.#colVer[field]) ?? 0
		return untrack((): readonly Value[] | null => {
			const c = this.#columns.get(field)
			const kept = c && c.epoch === epoch && c.formula === formula && c.type === type && c.ver === ver
			/** Whether no property has changed since. */
			const settled = kept && c.all === all
			const same = settled && c.rows === rows
			if (held) return same && !c.late?.size && !this.#pending.size && !this.#copies.size ? c.values : null
			// While a step is under way what it wrote is noted nowhere yet (and raw rows are copies elsewhere): read those, keep nothing.
			if (this.#copies.size || (same && this.#pending.size)) {
				const was = same && !formula && this.#caughtUp(c, f)
				if (!was || (this.raw && !this.#holds(was, f, null))) return rows.map((id) => this.cell(id, field).value)
				const values = was.slice()
				for (const id of this.#pending.keys()) {
					const i = this.#placeOf(id)
					if (i !== undefined) values[i] = this.cell(id, field).value
				}
				return values
			}
			// The first time it's asked for it reads the rows, as they are by now.
			if (same && (!formula || !c.late) && (c.asked || !asked || this.#says(c, f, null))) {
				c.asked ||= asked
				return this.#caughtUp(c, f)
			}
			const data = this.#data
			const valueOf = this.#valuesOf(f)
			const clock = formula ? clockKey() : ''
			const adds = settled && grownFrom(rows) === c.rows
			// A formula's after a write, or of other rows: only if it was worked out from what the rows hold now. One that can't say, once asked for, has rows to read again from `recalculate` alone, which names them all.
			const from = kept && formula && c.from && (c.late || !adds) ? this.#fromNow(c, f) : null
			const stands = kept && c.clock === clock && (!formula || !!from || (!c.from && (c.asked || !asked)) || (adds && !c.late))
			const keep = (values: Value[], from = formula ? this.#fromOf(f, values) : null) => {
				this.#columns.set(field, { rows, epoch, all, formula, type, ver, values, clock, late: null, from, asked })
				return values
			}
			// Rows added at the end: the column before, and the new rows' values.
			if (stands && adds && (c.asked || !asked)) {
				const was = this.#caughtUp(c, f)
				const added: Value[] = new Array(data.length - c.rows.length)
				for (let i = c.rows.length; i < data.length; i++) added[i - c.rows.length] = valueOf(data[i])
				// One copy of the column, not a copy and then the array grown again as the values go on.
				const values = was.concat(added)
				grown(was, values)
				return keep(this.#steady(values))
			}
			const change = stands && (from || !formula || same) ? this.#changeOf(c.rows, rows) : null
			if (change) {
				const again = new Set(c.late)
				for (const i of change.came) again.add(rows[i])
				const carried = same ? c.values : changed(c.values, carryList(c.values, change, rows.length, (i) => valueOf(data[i])), change)
				const values = c.late ? this.#readAgain(carried, c.late, f) : carried
				if (!formula) {
					if (this.#holds(values, f, null)) return keep(values)
				} else if (!c.from) return keep(values, null)
				else {
					const typed = this.#typedNow(values, f, c.from.typed, again)
					if (typed) return keep(values, { ...from!, typed })
				}
			}
			const values: Value[] = new Array(data.length)
			for (let i = 0; i < data.length; i++) values[i] = valueOf(data[i])
			return keep(this.#steady(values))
		})
	}
	/** What changed between two lists of the source's rows, when nothing changes them in place and it isn't too much. */
	#changeOf(before: string[], after: string[]): Change | null {
		const from = steadyVersion(before)
		const to = steadyVersion(after)
		return this.#still && from && to ? changeSince(from, to) : null
	}

	/** How many rows have a value typed over a field's formula (DataSource.typedIn): a look at what's stored, no formula worked out. */
	typedIn(field: string): number {
		const data = this.#data
		void this.#epoch
		if (!this.#fieldById.get(field)?.formula) return 0
		if (this.raw) void this.#colVer[field]
		let n = 0
		for (const r of data) if (Object.hasOwn((this.raw && this.#copies.size && this.#copies.get(r.id) || r).values, field)) n++
		return n
	}

	/** Reads a field's value in a row, typed or worked out. The field's own settings are state, read once here and not for each row. */
	#valuesOf(f: Field): (r: MemoryRow) => Value {
		const { id, formula } = f
		const none = emptyOf(f)
		return (r) => (isGiven(r.values, id) ? r.values[id] : formula ? this.#run(r, f, 0) : none === null || none === false ? none : emptyOf(f))
	}

	/** A column up to date with what was written since it was read. */
	#caughtUp(c: Column, f: Field): Value[] {
		if (c.late?.size) c.values = this.#readAgain(c.values, c.late, f)
		c.late = null
		return c.values
	}
	/** A copy of a column's values, with those of some rows read again. */
	#readAgain(was: Value[], ids: ReadonlySet<string>, f: Field): Value[] {
		if (!ids.size) return was
		const data = this.#data
		const valueOf = this.#valuesOf(f)
		const at: number[] = []
		for (const id of ids) {
			const i = this.#placeOf(id)
			if (i !== undefined && i < was.length) at.push(i)
		}
		at.sort((a, b) => a - b)
		const values = was.slice()
		for (const i of at) values[i] = valueOf(data[i])
		return this.#still ? changed(was, values, { gone: at, came: at }) : values
	}

	/**
	 * The fields a formula's value depends on, its own row's and nothing else but the day and the fields'
	 * settings: a template over fields that say what they hold themselves. Null for any other: a ref's
	 * name, a kind's text and an app's formula runner can change with nothing here changing, so those are
	 * worked out again on every change.
	 */
	#readsOf(f: Field, reads: Set<string> = new Set()): Set<string> | null {
		if (!this.#still || this.formulas || f.type === 'ref' || f.kind !== undefined) return null
		for (const m of (f.formula ?? '').matchAll(/\{([^}]+)\}/g)) {
			const g = this.#fieldByName.get(m[1].trim().toLowerCase())
			if (!g || reads.has(g.id)) continue
			reads.add(g.id)
			if (!this.#readsOf(g, reads)) return null
		}
		return reads
	}
	/** What a formula's column was just worked out from; null when that isn't all it depends on. */
	#fromOf(f: Field, values: readonly Value[]): Inputs | null {
		const reads = this.#readsOf(f)
		if (!reads) return null
		const cols: Inputs['cols'] = []
		for (const id of reads) {
			// Typed over a formula it reads: that's in no column of its own.
			if (this.#fieldById.get(id)!.formula) {
				if (this.typedIn(id)) return null
				continue
			}
			const col = this.#columnOf(id)
			const v = steadyVersion(col)
			// A list or a rich text changed in place is still the same one.
			if (!v || col.some((x) => typeof x === 'object' && x !== null)) return null
			cols.push([id, v])
		}
		return { reads, cols, settings: this.fields.map(settingsText), typed: this.#typedNow(values, f, null, NO_ROWS)! }
	}
	/** The same as the source is now, when the column still says what the rows hold, but for those written since; else null. */
	#fromNow(c: Column, f: Field, places: ArrayLike<number> | null = null): Inputs | null {
		const { from } = c
		if (!from || this.formulas || c.clock !== clockKey() || from.settings.length !== this.fields.length) return null
		if (this.fields.some((g, i) => settingsText(g) !== from.settings[i])) return null
		for (const id of from.reads) if (id !== f.id && this.#fieldById.get(id)!.formula && this.typedIn(id)) return null
		const cols: Inputs['cols'] = []
		for (const [id, was] of from.cols) {
			const values = this.#columnOf(id)
			const now = steadyVersion(values)
			if (!now || (now !== was && !changeSince(was, now)) || !this.#holds(values, this.#fieldById.get(id)!, places)) return null
			cols.push([id, now])
		}
		return { ...from, cols }
	}
	/** The rows with a value typed over a formula. Null when one that wasn't just read again has had one put in, taken out or changed in place since they were `was`. */
	#typedNow(values: readonly Value[], f: Field, was: ReadonlySet<string> | null, again: ReadonlySet<string>): Set<string> | null {
		const typed = new Set<string>()
		const data = this.#data
		for (let i = 0; i < data.length; i++) {
			const own = isGiven(data[i].values, f.id)
			if (own) typed.add(data[i].id)
			else if (!was?.size) continue
			if (was && !again.has(data[i].id) && (own !== was.has(data[i].id) || (own && !Object.is(values[i], data[i].values[f.id])))) return null
		}
		return typed
	}
	/**
	 * Whether the rows (at these places, null for all) hold what a column read of them. A raw row isn't to
	 * be changed in place (`data`), but one that was has always shown wherever the rows are read again:
	 * when they are other rows, for a formula after any write, and in a calculation. So what's kept
	 * is looked over there, which costs a read of each row's value and none of what's worked out from it.
	 */
	#holds(values: readonly Value[], f: Field, places: ArrayLike<number> | null): boolean {
		const data = this.#data
		const { id } = f
		const none = emptyOf(f)
		const n = places ? places.length : data.length
		for (let k = 0; k < n; k++) {
			const i = places ? places[k] : k
			const has = data[i].values
			const v = has[id]
			const x = values[i]
			if (v === x && v !== 0 && v !== undefined) continue
			if (Object.hasOwn(has, id) ? !Object.is(v, x) : x !== none && !(Array.isArray(x) && !x.length && Array.isArray(none))) return false
		}
		return true
	}
	[SURE](f: Field, places: ArrayLike<number> | null, asked: object): readonly Value[] | null {
		return this.#speaksFor(asked, 'cell') ? this.#sureOf(f, places) : null
	}
	#sureOf(f: Field, places: ArrayLike<number> | null): readonly Value[] | null {
		if (!this.#still || (f.formula && !this.#readsOf(f))) return null
		const values = this.#columnOf(f.id)
		return untrack(() => {
			const c = this.#columns.get(f.id)
			return c?.values === values && this.#says(c, f, places) ? values : null
		})
	}
	/** Whether a column says what the rows (at these places, null for all) hold now, or would work out to. */
	#says(c: Column, f: Field, places: ArrayLike<number> | null): boolean {
		if (c.late && f.formula) return false
		const values = this.#caughtUp(c, f)
		if (!f.formula) return this.#holds(values, f, places) && (!this.#still || objectsStand(values, places))
		return !!this.#fromNow(c, f, places) && !!this.#typedNow(values, f, c.from!.typed, NO_ROWS)
	}

	/** Raw, new rows from outside: the columns read before them (`epoch`) stay, with the rows that say something else (`other`), or say it in another object (`given`), to read again. */
	#carryColumns(epoch: number, other: string[], given: ReadonlyMap<string, string[]>, sure: ReadonlySet<string>): void {
		for (const [field, c] of this.#columns) {
			const keep = c.epoch === epoch && sure.has(field)
			c.epoch = untrack(() => this.#epoch)
			// What the rows hold by the next time an app asks is what it gets.
			c.asked = false
			this.#noteLate(field, c, keep, c.formula ? other : other.concat(given.get(field) ?? []), c.ver)
		}
	}
	/** After a step: the written fields' columns note the rows to read again, and their versions bump. */
	#patchColumns(changes: RowChange[], fieldsChanged: boolean) {
		if (fieldsChanged) {
			// The rows a step wrote are named below (a removed option's, a retype's). What the others store is as
			// it was, so a column of stored values stays, to be looked over when it's next asked for.
			untrack(() => {
				for (const id of this.#told.keys()) if (!this.#fieldById.has(id)) this.#told.delete(id)
				for (const [id, c] of this.#columns) {
					const f = this.#fieldById.get(id)
					if (!this.#still || !f || c.formula || f.kind !== undefined) this.#columns.delete(id)
				}
				this.#colAll++
			})
		}
		// A change names a row by its id: with two of one id, which one it was isn't told.
		if (this.raw && this.#columns.size && !this.#placesNow().once) this.#columns.clear()
		const byField = new Map<string, string[]>()
		for (const c of changes) {
			if (c.kind !== 'update') continue
			for (const f of c.fields) {
				let list = byField.get(f)
				if (!list) byField.set(f, (list = []))
				list.push(c.row)
			}
		}
		if (!byField.size) return
		untrack(() => {
			const any = (this.#colVer['\u0000'] ?? 0) + 1
			for (const [field, rows] of byField) {
				const ver = (this.#colVer[field] ?? 0) + 1
				const c = this.#columns.get(field)
				// A formula's column is below: it reads any field.
				if (c && !c.formula) {
					// Written along with other rows coming or going: looked over at the next ask, as every row is read then.
					if (c.rows !== this.rows) c.asked = false
					this.#noteLate(field, c, c.ver === ver - 1, rows, ver)
				}
				this.#colVer[field] = ver
			}
			for (const [field, c] of this.#columns) {
				if (!c.formula) continue
				// Typed over in place of the formula, its own field too.
				const rows = [...byField].flatMap(([f, ids]) => (f === field || c.from?.reads.has(f) ? ids : []))
				this.#noteLate(field, c, c.ver === any - 1 && !!c.from && !this.formulas, rows, any)
			}
			this.#colVer['\u0000'] = any
		})
	}
	/** One column after a step that wrote it: the rows to read again, or dropped (`keep`: whether it can say) to be read whole when next asked for. */
	#noteLate(field: string, c: Column, keep: boolean, rows: readonly string[], ver: number): void {
		const late = (c.late ??= new Set())
		if (keep) for (const id of rows) late.add(id)
		if (!keep || late.size > Math.max(64, c.rows.length / 4)) return void this.#columns.delete(field)
		c.ver = ver
	}

	/**
	 * A formula's value in a row: `{Name}` reads that field (formulas in formulas, three deep). A
	 * text formula keeps the marks of the rich text it reads: `{Notes}` in bold stays bold.
	 */
	#run(r: MemoryRow, f: Field, depth: number): Value {
		return this.formulas ? this.#runFull(r, f, depth).value : this.#template(r, f, depth)
	}

	/** A formula's value in a row, with the app's runner's error when it has one. */
	#runFull(r: MemoryRow, f: Field, depth: number): { value: Value; error?: string } {
		const runner = this.formulas
		if (!runner) return { value: this.#template(r, f, depth) }
		const read = (id: string): Value => {
			const g = this.#fieldById.get(id)
			if (!g) return null
			if (isGiven(r.values, g.id)) return r.values[g.id]
			if (!g.formula) return emptyOf(g)
			// Formulas in formulas, a few deep: a loop reads as empty rather than running forever.
			if (g.id === f.id || depth > 8) return null
			if ($effect.tracking()) void this.#again[g.id]
			return this.#run(r, g, depth + 1)
		}
		const out = runner.run(f, this.fields, read)
		return out.error ? { value: out.value ?? emptyOf(f), error: out.error } : { value: out.value ?? emptyOf(f) }
	}

	#template(r: MemoryRow, f: Field, depth: number): Value {
		const parts: Value[] = []
		let rich = false
		const src = f.formula!
		const re = /\{([^}]+)\}/g
		let at = 0
		for (let m = re.exec(src); m; m = re.exec(src)) {
			parts.push(src.slice(at, m.index))
			at = re.lastIndex
			const g = this.#fieldByName.get(m[1].trim().toLowerCase())
			if (!g || g.id === f.id || depth > 3) continue
			if ((g.formula || g.type === 'ref' || g.kind !== undefined) && $effect.tracking()) void this.#again[g.id]
			const v = isGiven(r.values, g.id) ? r.values[g.id] : g.formula ? this.#run(r, g, depth + 1) : emptyOf(g)
			if (f.type === 'text' && !f.plain && g.type === 'text' && isRich(v)) {
				rich = true
				parts.push(v)
			} else if (f.type === 'ref' && g.type === 'ref') parts.push(Array.isArray(v) ? v.join(', ') : String(v ?? ''))
			else parts.push(formatValue(v, g, this.kinds))
		}
		parts.push(src.slice(at))
		// With marks, the result goes through the text parse as the rich editor's text does (core/rich).
		const joined = rich ? joinRich(parts) : null
		const text = joined === null ? (parts as string[]).join('') : isRich(joined) ? richText(joined.rich) : plainText(joined)
		const parsed = typeOf(f, this.kinds).parse(text.trim(), f).value
		return parsed === undefined || parsed === '' ? emptyOf(f) : parsed
	}

	/**
	 * Each row's last copy, reused by the next undo step until the row changes (#touch drops it), so
	 * a step costs what it touched, not a deep copy of every row. The copies are shared between
	 * steps and never changed: #restore copies what it takes from one before it goes into a live row.
	 */
	#snapCache = new Map<string, MemoryRow>()
	/**
	 * Deep rows: the last step's rows, and the rows written since (#touch). While the rows are the same
	 * array, as long, the next step copies that list and takes a new copy of only the rows written,
	 * rather than looking every row up. Anything else (rows added, removed or moved, new data, a field
	 * changed) drops it.
	 */
	#lastSnap: { data: MemoryRow[]; rows: MemoryRow[] } | null = null
	#snapDirty = new Set<string>()
	/** A deep copy of the data: what undo goes back to. */
	#snap(kind: 'all' | 'order' = 'all'): Snapshot {
		// Raw rows never change, so the step can keep them as they are (whether an id repeats is noted for #between).
		if (this.raw && kind === 'order') return (this.#placesNow(), orderThen(this.#rowsThen()))
		if (kind === 'order') return { order: this.#data.map((r) => r.id) }
		const gone = this.#left.size ? { gone: [...this.#left].filter((id) => !this.#row(id)) } : {}
		if (this.raw) return (this.#placesNow(), allThen(this.#fieldsThen(), this.#rowsThen(), gone.gone))
		const snapOf = (r: MemoryRow) => {
			let snap = this.#snapCache.get(r.id)
			// $state.snapshot is already a deep copy.
			if (!snap) this.#snapCache.set(r.id, (snap = $state.snapshot(r) as MemoryRow))
			return snap
		}
		const data = untrack(() => this.#data)
		const last = this.#lastSnap
		let rows: MemoryRow[]
		if (last && last.data === data && last.rows.length === untrack(() => data.length)) {
			rows = last.rows.slice()
			this.#byId()
			for (const id of this.#snapDirty) {
				const i = this.#pos.get(id)
				if (i !== undefined) rows[i] = untrack(() => snapOf(data[i]))
			}
		} else rows = untrack(() => data.map(snapOf))
		this.#lastSnap = { data, rows }
		this.#snapDirty.clear()
		return { fields: this.#fieldsThen(), rows, ...gone }
	}
	/** A copy of the properties, each the last one while nothing in it changed. */
	#fieldsThen(): Field[] {
		return untrack(() => (this.#fieldById, settingsCopies(this.fields)))
	}

	#depth = 0

	/**
	 * Several changes as one undo step (moving a card to another group and placing it). `link` ties
	 * the step to steps in other sources (transactAll); a linked step that changed nothing isn't kept.
	 * A `change` that throws is taken back, whatever it had done, and the error goes on.
	 */
	transact(label: string, change: () => void, link?: StepLink) {
		this.#commit(label, change, undefined, 'all', link)
	}

	/**
	 * Changes the app makes in answer to the last step, kept in that step: a task checked Done gets
	 * its Completed date, and one Undo takes both back, as one Redo puts both back. Run it right
	 * after the change it answers (a `subscribe` listener, or a microtask after it). With no step to
	 * join (none yet, or the last only moved rows), it's a step of its own, named `label`.
	 */
	followUp(change: () => void, label = 'Edit') {
		const last = this.past.at(-1)
		if (!last || this.#depth || this.#orderOnly(last.before)) return this.#commit(label, change)
		this.#sound()
		this.#attempt(change)
		if (!this.#pending.size && !this.#fieldsChanged && !this.#moved) return
		this.#merge = null
		this.future = []
		this.#emit()
	}

	linkAt(which: 'undo' | 'redo') {
		return (which === 'undo' ? this.past : this.future).at(-1)?.link
	}

	/** Whether the last step changed only the rows' order, so its undo and redo keep only that. */
	#orderOnly = (s: Snapshot) => 'order' in s

	/** The last step's merge key: a write with the same key joins it (a field written as it's typed is one undo step). */
	#merge: string | null = null

	#commit(label: string, change: () => void, merge?: string, kind: 'all' | 'order' = 'all', link?: StepLink) {
		// Inside a transaction the outer commit keeps the one snapshot.
		if (this.#depth) return change()
		this.#sound()
		const joins = !!merge && merge === this.#merge && this.past.length > 0
		const before = joins ? null : this.#snap(kind)
		this.#attempt(change, before)
		// A linked step that changed nothing (a catch that wrote no Journal entry) leaves no step to undo.
		if (link && !this.#pending.size && !this.#fieldsChanged && !this.#moved) return
		if (before) this.past = [...this.past.slice(-LIMIT), { label, before, ...(link ? { link } : {}) }]
		this.#merge = merge ?? null
		this.future = []
		this.lastLabel = label
		this.#emit()
	}

	/** Runs a step's change. One that throws half way leaves nothing of what it did: no half of an import, with no step to undo it. */
	#attempt(change: () => void, before: Snapshot | null = null) {
		const back = before && !this.#orderOnly(before) ? before : this.raw ? allThen(this.#fieldsThen(), this.#rowsThen()) : this.#snap()
		this.#depth++
		try {
			change()
		} catch (error) {
			this.#copies.clear()
			this.#restore(back)
			// Nothing was told of the change, so nothing is of its going; what was read half way is read again.
			this.#pending.clear()
			this.#fieldsChanged = this.#moved = false
			this.#columns.clear()
			this.#colAll++
			this.#epoch++
			throw error
		} finally {
			this.#depth--
		}
	}

	/**
	 * Puts a snapshot back into the rows that are there: a row keeps its object and only the values
	 * that differ change, so undoing a move or an edit redraws what it touched, not every value.
	 */
	#restore(s: Snapshot) {
		if ('order' in s) {
			if (!this.raw || !sharedBy(s) || !this.#restoreOrder(this.#thenOf(s))) {
				const order = s.order.flatMap((id): MemoryRow[] => { const r = this.#row(id); return r ? [r] : [] })
				this.#data = this.#withArrived(order)
			}
			this.#moved = true
			return
		}
		// Fields keep their objects too when the step didn't change them (most steps don't).
		const fields = this.#fieldsThen()
		if (fields !== s.fields && !(fields.length === s.fields.length && fields.every((f, i) => f === s.fields[i])) && JSON.stringify(fields) !== JSON.stringify(s.fields)) {
			this.fields = s.fields
			this.#fieldsChanged = true
		}
		if (this.raw) return this.#restoreRaw(s)
		const rows = this.#withArrived(s.rows, s.gone)
		const was = this.#byId()
		this.#noteRows(untrack(() => this.#data), rows)
		this.#data = rows.map((snap) => {
			const r = was.get(snap.id)
			// A copy: the snapshot is shared with other steps and must stay as it is. (Svelte's state keeps
			// writes off the object it wraps today; the copy doesn't lean on that.)
			if (!r) return structuredClone(snap)
			for (const k of Object.keys(r.values)) if (!Object.hasOwn(snap.values, k)) this.#unset(r, k)
			for (const [k, v] of Object.entries(snap.values)) this.#set(r, k, v, false)
			return r
		})
	}

	/** Raw: the rows as at a step go back as they are (they never change); a row whose object differs redraws. */
	#restoreRaw(s: Snapshot & { gone?: string[] }) {
		const then = this.#thenOf(s)
		const now = this.#rowsThen()
		const since = this.#between(then, now)
		const list = then.list()
		const extra = since && this.#arrivedSince(list, since, s.gone)
		const rows = extra ? (extra.length ? list.concat(extra) : list) : this.#withArrived(list, s.gone)
		const back = !extra ? RowsThen.of(rows) : extra.length ? then.with({ gone: [], came: extra.map((_, i) => list.length + i) }, rows) : then
		const change = this.#between(now, back)
		this.#noteRows(this.#now, rows, change)
		const put = (snap: MemoryRow, r: MemoryRow | undefined) => {
			if (!r || r === snap) return
			for (const k of new Set([...Object.keys(r.values), ...Object.keys(snap.values)]))
				if (Object.hasOwn(r.values, k) !== Object.hasOwn(snap.values, k) || !same(r.values[k], snap.values[k])) this.#touch(snap.id, 'update', k)
			this.#bump(snap.id)
		}
		if (change) for (const i of [...change.came, ...change.other].sort((a, b) => a - b)) put(rows[i], this.#row(rows[i].id))
		else for (const snap of rows) put(snap, this.#row(snap.id))
		this.#data = rows
		this.#then = { of: rows, rows: back }
	}
	/** Raw: the rows there now in the order they had at a step. False when that's too much to tell from what changed. */
	#restoreOrder(then: RowsThen<MemoryRow>): boolean {
		const since = this.#between(then, this.#rowsThen())
		if (!since) return false
		const rows = then.list()
		const extra = this.#arrivedSince(rows, since)
		// Those whose place didn't change as they are now, and the rest by what's there: one that has gone stays gone.
		for (const i of since.gone) rows[i] = this.#row(rows[i].id)!
		if (since.other.length) {
			const to = placesAfter(since, rows.length, this.#now.length)
			for (let i = 0; i < rows.length; i++) if (to[i] >= 0) rows[i] = this.#now[to[i]]
		}
		this.#data = rows.filter(Boolean).concat(extra)
		return true
	}

	undo() {
		this.#merge = null
		const step = this.past.at(-1)
		if (!step) return
		this.#sound()
		this.#keepFilled(step.before)
		this.future = [...this.future, { label: step.label, before: this.#snap(this.#orderOnly(step.before) ? 'order' : 'all'), link: step.link }]
		this.past = this.past.slice(0, -1)
		this.#restore(step.before)
		this.lastLabel = step.label
		this.#emit({ step: 'undo' })
		step.link?.undone(this)
	}

	/**
	 * Undoing past the step that added a row takes the row away. One with a page, or with values typed
	 * since it was added, goes into the trash with them: redo brings it back, but the next edit ends
	 * what redo can do. It goes as it was at its fullest, before its values were undone.
	 */
	#keepFilled(before: Snapshot) {
		if ('order' in before) return
		const then = this.raw ? this.#thenOf(before) : null
		const change = then && this.#between(then, this.#rowsThen())
		if (change && !change.came.length) return
		const list = before.rows
		const stays = new Set(change ? change.gone.map((i) => list[i].id) : list.map((r) => r.id))
		const data = untrack(() => this.#data)
		const going = new Map<string, { r: MemoryRow; at: number }>()
		const look = (at: number) => {
			const r = data[at]
			if (!stays.has(r.id) && !this.#arrived.has(r.id)) going.set(r.id, { r, at })
		}
		if (change) change.came.forEach(look)
		else for (let at = 0; at < data.length; at++) look(at)
		if (!going.size) return
		// The undone steps since, newest state first: the first that has the row has all that was typed in it.
		const full = new Map<string, MemoryRow>()
		const seen = new Set<readonly MemoryRow[]>()
		for (const s of this.future) {
			if ('order' in s.before) continue
			for (const run of s.before.then?.runs ?? [s.before.rows]) {
				if (seen.has(run)) continue
				seen.add(run)
				for (const r of run) if (going.has(r.id) && !full.has(r.id)) full.set(r.id, r)
			}
			if (full.size === going.size) break
		}
		const typed = (r: MemoryRow) => JSON.stringify(this.fields.filter((f) => !f.auto).map((f) => $state.snapshot(r.values[f.id]) ?? null))
		const kept = [...going].flatMap(([id, { r, at }]) => {
			const was = full.get(id) ?? r
			return this.bodies[id] != null || (was !== r && typed(was) !== typed(r)) ? [{ row: structuredClone($state.snapshot(was)) as MemoryRow, at, deleted: Date.now() }] : []
		})
		if (kept.length) this.#trash = [...kept.reverse(), ...this.#trash.filter((t) => !going.has(t.row.id))]
	}

	redo() {
		const step = this.future.at(-1)
		if (!step) return
		this.#sound()
		this.past = [...this.past, { label: step.label, before: this.#snap(this.#orderOnly(step.before) ? 'order' : 'all'), link: step.link }]
		this.future = this.future.slice(0, -1)
		this.#restore(step.before)
		this.lastLabel = step.label
		this.#emit({ step: 'redo' })
		step.link?.redone(this)
	}

	write(edits: Edit[], label = 'Edit', merge?: string) {
		if (!edits.length) return
		// A row given its Last edited time or by (an import) keeps what it's given.
		const dated = new Set(edits.filter((e) => !e.revert && this.#editStamps().some((f) => f.id === e.field)).map((e) => e.row))
		this.#commit(label, () => {
			for (const e of edits) {
				const r = this.#row(e.row)
				if (!r) continue
				if (e.revert) this.#unset(r, e.field)
				else this.#set(r, e.field, e.value as Value, !dated.has(e.row))
			}
		}, merge)
	}

	/** Text parsed for each field's type. Returns the edits it left out: they don't fit, or can't be changed. */
	writeText(edits: TextEdit[], label = 'Edit', merge?: string): TextEdit[] {
		const left: TextEdit[] = []
		const writes: { e: TextEdit; f: Field; r: MemoryRow; clear: boolean }[] = []
		for (const e of edits) {
			const f = this.#fieldById.get(e.field)
			const r = this.#row(e.row)
			const clear = !e.text.trim() && f?.type !== 'checkbox'
			const p = !f || !r || f.readOnly ? null : clear ? { value: null } : typeOf(f, this.kinds).parse(e.text, f)
			// A new option is a change to the property, which `addOptions` (else `editFields`) says whether people may make.
			if (!p || (p.value === undefined && !(p.create && (this.can.addOptions ?? this.can.editFields)))) left.push(e)
			else writes.push({ e, f: f!, r: r!, clear })
		}
		if (!writes.length) return left
		// One step, so a choice the typing made goes away with it on undo.
		this.#commit(label, () => {
			for (const { e, f, r, clear } of writes) {
				if (clear) {
					this.#unset(r, e.field)
					continue
				}
				let p = typeOf(f, this.kinds).parse(e.text, f)
				if (p.value === undefined && p.create) {
					// A choice that isn't one yet becomes one, as typing it into Notion does.
					for (const l of p.create) f.options = sortOptions([...(f.options ?? []), { id: newId('opt'), label: l, hue: HUES[(f.options?.length ?? 0) % HUES.length] }], f.optionSort)
					this.#fieldsChanged = true
					p = typeOf(f, this.kinds).parse(e.text, f)
				}
				if (p.value !== undefined) this.#set(r, e.field, p.value)
			}
		}, merge)
		return left
	}

	reorder(order: string[]) {
		this.#commit('Reorder', () => {
			// Each row's place in the order (its last, should an id repeat); rows it doesn't name follow, as they were.
			const rank = new Map(order.map((id, i) => [id, i]))
			const named: MemoryRow[][] = new Array(order.length)
			const rest: MemoryRow[] = []
			for (const r of this.#data) {
				const i = rank.get(r.id)
				if (i === undefined) rest.push(r)
				else (named[i] ??= []).push(r)
			}
			const sorted: MemoryRow[] = []
			for (const rows of named) if (rows) for (const r of rows) sorted.push(r)
			this.#data = sorted.concat(rest)
			this.#moved = true
		}, undefined, 'order')
	}

	moveRows(ids: string[], to: number) {
		this.#commit(ids.length === 1 ? 'Move row' : `Move ${ids.length} rows`, () => {
			const data = this.#data
			const at = this.#placesOf(new Set(ids))
			const moving = at.map((i) => data[i])
			const rest = this.#without(data, at)
			const i = Math.max(0, Math.min(to, rest.length))
			this.#data = rest.slice(0, i).concat(moving, rest.slice(i))
			this.#moved = true
		}, undefined, 'order')
	}

	setFormula(field: string, formula: string | undefined, typed: 'keep' | 'replace' = 'keep') {
		this.#commit(formula ? 'Set formula' : 'Remove formula', () => {
			const f = this.#fieldById.get(field)
			if (!f) return
			if (formula?.trim()) {
				f.formula = formula
				// A formula property takes the type of what its formula gives (FormulaRunner.resultType).
				const type = f.readOnly ? this.formulas?.resultType?.(formula, f, this.fields) : undefined
				if (type && type !== f.type) f.type = type
			} else delete f.formula
			this.#fieldsChanged = true
			if (typed === 'replace') for (const r of this.data) this.#unset(r, field)
		})
	}

	/** `init`: what the field starts with beside its type and name (a field kind's `kind` and options). Its name is the given one, else its kind's label, else its type's. */
	addField(type: FieldType, name?: string, at?: number, init?: Partial<Omit<Field, 'id' | 'type'>>) {
		const id = newId('field')
		this.#commit('Add property', () => {
			const taken = new Set(this.fields.map((f) => f.name))
			const base = name ?? init?.name ?? this.kinds?.get(init?.kind)?.label ?? TYPES[type].label
			let n = base
			for (let i = 2; taken.has(n); i++) n = `${base} ${i}`
			const f: Field = { ...(type === 'choice' || type === 'multi' ? { options: [] } : {}), ...structuredClone(init ?? {}), id, name: n, type }
			this.fields.splice(at ?? this.fields.length, 0, f)
			this.#fieldsChanged = true
			// An ID numbers the rows there are, in order; a Created or Last edited property starts empty
			// where the rows don't say when (a row's own value under the new id is kept).
			if (f.auto === 'id') {
				const made = this.fields.find((x) => x.id === id)!
				for (const r of this.#data) this.#set(r, id, this.#takeId(made))
			}
		})
		return id
	}

	updateField(id: string, patch: Partial<Omit<Field, 'id'>>) {
		const f = this.#fieldById.get(id)
		if (!f) return
		// A change of kind is a change of type too, even between two kinds stored the same way.
		const retype = (!!patch.type && patch.type !== f.type) || ('kind' in patch && patch.kind !== f.kind)
		this.#commit(retype ? 'Change type' : 'Edit property', () => {
			const old = structuredClone($state.snapshot(f)) as Field
			Object.assign(f, patch)
			this.#fieldsChanged = true
			// An option that's gone leaves the values that held it.
			if (patch.options && old.options && !retype) {
				const kept = new Set(patch.options.map((o) => o.id))
				if (old.options.some((o) => !kept.has(o.id)))
					for (const r of this.data) {
						const v = r.values[id]
						if (Array.isArray(v)) this.#set(r, id, v.filter((x) => kept.has(x)))
						else if (typeof v === 'string' && !kept.has(v)) this.#unset(r, id)
					}
			}
			// A relation that takes one page now keeps the first.
			if (!retype && old.many && !f.many && f.type === 'ref')
				for (const r of this.data) {
					const v = r.values[id]
					if (Array.isArray(v) && v.length > 1) this.#set(r, id, v[0])
				}
			if (!retype) return
			if ((f.type === 'choice' || f.type === 'multi') && !f.options) f.options = []
			// Two kinds stored the same way that write and read values the same way: the values stay as they are.
			const was = typeOf(old, this.kinds)
			const now = typeOf(f, this.kinds)
			if (old.type === f.type && was.format === now.format && was.parse === now.parse) return
			// Typed values carry over as text, read again as the new type; ones that don't fit go.
			for (const r of this.data) {
				if (!Object.hasOwn(r.values, id)) continue
				const v = $state.snapshot(r.values[id]) as Value
				let p = convertValue(v, old, f, this.kinds)
				if (p.value === undefined && p.create) {
					for (const label of p.create) f.options = sortOptions([...(f.options ?? []), { id: newId('opt'), label, hue: HUES[(f.options?.length ?? 0) % HUES.length] }], f.optionSort)
					p = convertValue(v, old, f, this.kinds)
				}
				if (p.value === undefined) this.#unset(r, id)
				else this.#set(r, id, p.value)
			}
		})
	}

	removeField(id: string) {
		this.#commit('Delete property', () => {
			this.fields = this.fields.filter((f) => f.id !== id)
			this.#fieldsChanged = true
			for (const r of this.data) this.#unset(r, id)
		})
	}

	/** Moves a property to just before `before` (null: last) in the table's own order, the one a new view starts in. */
	moveField(id: string, before: string | null) {
		const f = this.#fieldById.get(id)
		if (!f || id === before) return
		this.#commit('Move property', () => {
			const rest = this.fields.filter((x) => x.id !== id)
			const at = before === null ? -1 : rest.findIndex((x) => x.id === before)
			rest.splice(at < 0 ? rest.length : at, 0, f)
			this.fields = rest
			this.#fieldsChanged = true
		})
	}

	/** Copies a property, its settings and every row's value, just after it, named "<name> 2" (or 3, …). Returns the copy's id. */
	duplicateField(id: string) {
		const f = this.#fieldById.get(id)
		if (!f || f.primary) return undefined
		const copy = newId('field')
		this.#commit('Duplicate property', () => {
			const taken = new Set(this.fields.map((x) => x.name.toLowerCase()))
			let i = 2
			while (taken.has(`${f.name} ${i}`.toLowerCase())) i++
			const n = `${f.name} ${i}`
			const { reverse: _, ...rest } = structuredClone($state.snapshot(f)) as Field
			this.fields.splice(this.fields.indexOf(f) + 1, 0, { ...rest, id: copy, name: n })
			this.#fieldsChanged = true
			for (const r of this.data) if (Object.hasOwn(r.values, id)) this.#set(r, copy, structuredClone($state.snapshot(r.values[id])))
		})
		return copy
	}

	/** Adds an empty row (at `at`, else last) and returns its id. */
	addRow(at?: number) {
		const id = newId('row')
		this.#commit('Add row', () => {
			const row = { id, values: this.#stampNew() }
			if (this.raw) this.#addAt(row, at)
			else this.data.splice(at ?? this.data.length, 0, row)
			this.#touch(id, 'add')
		})
		return id
	}

	/** Adds empty rows one after another (from `at`, else last), as one undo step and one change event, and returns their ids. */
	addRows(count: number, at?: number) {
		const ids: string[] = []
		if (count > 0)
			this.transact(count === 1 ? 'Add row' : `Add ${count} rows`, () => {
				for (let k = 0; k < count; k++) ids.push(this.addRow(at === undefined ? undefined : at + k))
			})
		return ids
	}

	removeRows(ids: string[]) {
		const set = new Set(ids)
		const deleted = Date.now()
		const gone: TrashItem[] = []
		this.#commit(ids.length === 1 ? 'Delete row' : `Delete ${ids.length} rows`, () => {
			const data = this.#data
			const out = this.#placesOf(set)
			for (const at of out) {
				this.#touch(data[at].id, 'remove')
				gone.push({ row: structuredClone($state.snapshot(data[at])) as MemoryRow, at, deleted })
			}
			this.#data = this.#without(data, out)
			// Into the trash, newest first (a row deleted again replaces its older copy), before the change
			// is told, so it's saved with it. Undo puts the rows back from its own snapshot; `trashed` leaves out the rows that are back.
			if (gone.length) this.#trash = [...gone.reverse(), ...this.#trash.filter((t) => !set.has(t.row.id))]
		})
		for (const { row } of gone) if (this.#arrived.has(row.id)) this.#left.add(row.id)
	}

	/** Rows deleted with `removeRows`, newest first, with where they were. Kept apart from the undo steps. */
	#trash = $state.raw<TrashItem[]>([])
	/** Which rows are there. Read as `rows` is: what asks wakes when they change. */
	#here = (): { has(id: string): boolean } => positionsOf(this.rows)
	/** The trash whole, as persistSource saves it and puts it back. */
	get trash(): TrashItem[] {
		const here = this.#here()
		return this.#trash.filter((t) => !here.has(t.row.id))
	}
	/** An item whose row is back stays, unseen: undoing a restore, or redoing a delete, puts the row in the trash again. */
	set trash(items: TrashItem[]) {
		const given = new Set(items.map((t) => t.row.id))
		const here = untrack(() => new Set(this.rows))
		const unseen = untrack(() => this.#trash).filter((t) => here.has(t.row.id) && !given.has(t.row.id))
		this.#trash = unseen.length ? [...items, ...unseen].sort((a, b) => b.deleted - a.deleted) : items
	}

	/** The trash (DataSource.trashed): rows deleted and not back, newest first. */
	trashed(): TrashedRow[] {
		const here = this.#here()
		return this.#trash.filter((t) => !here.has(t.row.id)).map((t) => ({ id: t.row.id, deleted: t.deleted, values: t.row.values as Record<string, Value> }))
	}

	/** Brings rows back from the trash where they were (as near as the rows now allow), one undo step. Their pages come back with them. */
	restoreRows(ids: string[]) {
		const here = this.#here()
		const wanted = new Set(ids)
		const back = this.#trash.filter((t) => wanted.has(t.row.id) && !here.has(t.row.id)).sort((a, b) => a.at - b.at)
		if (!back.length) return
		this.#commit(back.length === 1 ? 'Restore row' : `Restore ${back.length} rows`, () => {
			for (const t of back) {
				const row = structuredClone(t.row)
				for (const f of this.fields) if (Object.hasOwn(row.values, f.id)) row.values[f.id] = valueForNow(row.values[f.id], f, this.kinds)
				// `+`: a saved trash without the place puts it first.
				if (this.raw) this.#addAt(row, +t.at)
				else this.data.splice(Math.min(t.at, this.#data.length), 0, row)
				this.#touch(row.id, 'add')
			}
		})
	}

	/** Deletes rows in the trash for good, pages and all. Not an undo step; the undo steps let go of them too, so none can bring them back. */
	purgeRows(ids: string[]) {
		const here = this.#here()
		const set = new Set(ids.filter((id) => !here.has(id)))
		if (!set.size) return
		this.#trash = this.#trash.filter((t) => !set.has(t.row.id))
		const [out, left] = [new Map(), new Map()]
		const without = (steps: Step[]) => steps.map((s): Step => {
			const { before } = s
			// An order keeps the row's place, should one of its id come back, and nothing it held.
			const then = sharedBy(before)
			if ('order' in before) return then ? { ...s, before: orderThen(then.without(set, left, (id) => ({ id, values: {} }))) } : s
			const { fields, gone } = before
			return { ...s, before: then ? allThen(fields, then.without(set, out), gone) : { ...before, rows: before.rows.filter((r) => !set.has(r.id)) } }
		})
		this.past = without(this.past)
		this.future = without(this.future)
		for (const id of set) {
			delete this.bodies[id]
			this.#touch(id, 'remove')
		}
		this.#emit({ rows: [...set], step: 'none' })
	}
}
