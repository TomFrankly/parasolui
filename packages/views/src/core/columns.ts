/**
 * Reading a field over every row at once, for the query (sort, filter, search, group) and the
 * summaries: a source's column (DataSource.column) when it has one, else a `cell` per row, and what
 * the views work out from a column kept with it while it's the same array:
 *
 * - `dictOf`: the column's distinct values, and which one each row has (a slot per row). A filter
 *   tests, a search formats and a sort compares each distinct value once, however many rows share it.
 * - `positionsOf`: each row's place in the source's rows, to read a column for some rows.
 * - `lowerTextOf`: the distinct values as lowercased text, for a search, kept while the field's
 *   settings stay the same (`settingsKey`).
 */
import type { DataSource, Field, Value } from './model'
import { formatValue } from './types'
import { clockKey } from './clock'
import { settingsText } from './settings.svelte'
import { isState } from './is-state.svelte'
import { heldIn, holdsStill, type Held } from './held'
import { carryInts, changeSince, copied, placesAfter, startsOver, steadyVersion, type Change, type Version } from './changes'

/** Every row's value of a field, in `source.rows`' order. */
export function columnOf(source: DataSource, field: string): readonly Value[] {
	return source.column?.(field) ?? idsOf(source).map((r) => source.cell(r, field).value)
}

/**
 * Asks a source for a field's column if it says what each `cell` of these rows would now (by their
 * places, null for every row); null when it doesn't, or the source can't tell. Inside the package only.
 * `asked` is the source as the views have it: one that wraps another, or has its own `cell`, isn't
 * spoken for by the one inside.
 */
export const SURE = Symbol('sure')
export type Sure = { [SURE]?(f: Field, places: ArrayLike<number> | null, asked: object): readonly Value[] | null }
/**
 * A field's column, for what's kept to check itself against: not the ask an app's own first `column`
 * is, which reads what the rows hold by then. A change there wakes who asks only when `heard`; `held`
 * is one that's there already and says what's stored now, or null. Undefined when `asked` (see SURE)
 * has a `column` of its own.
 */
export const QUIET = Symbol('quiet')
export type Quiet = { [QUIET]?(field: string, how: 'heard' | 'unheard' | 'held', asked: object): readonly Value[] | null | undefined }
/** A field's column if it's there already (null when not); undefined when the source can't tell. */
export const columnHeld = (s: DataSource & Quiet, field: string): readonly Value[] | null | undefined => s[QUIET]?.(field, 'held', s)
/** How an answer goes by a column: it looked at a row's value there, by a rule's test, to sort, to search. */
export const READ = 1
export const TESTED = 2
export const SORTED = 4
export const SEARCHED = 8
/**
 * The version of a column a kept answer goes by, `how` it does: undefined when the source can't say,
 * or a list or an object there has been changed in place and the answer would be another now. A
 * column it looked at no row of can't change it, so a change there wakes nothing. `ask`: as an app does.
 */
export function goneBy(s: DataSource & Quiet, field: string, how: number, ask = false): Version | undefined {
	const read = (how & READ) !== 0
	const values = (ask && read ? undefined : s[QUIET]?.(field, read ? 'heard' : 'unheard', s)) ?? s.column!(field)
	if (read) {
		lookOver(values)
		const d = dicts.get(values)
		if (d && ((how & TESTED && !standing(d)) || (how & SORTED && !takeUp(d, SORTED)) || (how & SEARCHED && !takeUp(d, SEARCHED)))) return undefined
	}
	return steadyVersion(values)
}

/**
 * Arrays made by adding to the end of another (`grown`): the new one, and the one it grew from,
 * held weakly. Held strongly, each array would keep every one before it, a whole load's worth of
 * copies, and the collector would walk the chain one link at a time.
 */
const bases = new WeakMap<readonly unknown[], WeakRef<readonly unknown[]>>()
/**
 * Says that `after` is `before` with items added at its end, nothing else changed (rows coming in
 * parts): what's kept for `before` (each id's place, a column's distinct values, a sort's ranks) is
 * carried over and added to, costing the new items rather than the whole array. Returns `after`.
 *
 * For a source filling in parts (DataSource `loading`): its `rows`, and each `column`, a new array
 * per part, each made this way from the one before.
 *
 *   const rows = grown(this.rows, [...this.rows, ...part.map((r) => r.id)])
 *
 * Nothing checks it: `after` must start with `before`'s items, in place, and neither array may be
 * changed in place afterwards (make a new one, not `grown`, for any other change).
 */
export function grown<T>(before: readonly T[], after: readonly T[]): readonly T[] {
	if (after !== before && after.length >= before.length) bases.set(after, new WeakRef(before))
	return after
}
/** Whether `after` was made by adding to the end of another (`grown`). */
export const isGrown = (after: readonly unknown[]): boolean => bases.has(after)
/** The array `after` grew from (`grown`), if it was made that way and is still about. */
export const grownFrom = <T>(after: readonly T[]): readonly T[] | undefined => bases.get(after)?.deref() as readonly T[] | undefined
/** What `after` grew from (`grown`), if it was made that way and `kept` holds something for it. */
function grewFrom<K extends readonly unknown[], V>(after: K, kept: WeakMap<K, V>): { before: K; was: V } | null {
	const before = bases.get(after)?.deref() as K | undefined
	const was = before && kept.get(before)
	return before && was ? { before, was } : null
}

const positions = new WeakMap<readonly string[], Places>()
/** The numbers ids go by, shared by the lists made from one another; only the newest list's Places may read them. */
type Book = { number: Map<string, number>; owner: Places; next: number }
/**
 * Each id's place in a list (the first, should one repeat), as a Map would say. A list made from
 * another (`changed`) takes over its Map of ids and shifts the places, an array of numbers, so a row
 * added or removed doesn't cost a new Map of every row. A list whose Map was taken over makes its
 * own again if it's still asked.
 */
export class Places {
	#ids: readonly string[]
	#book: Book
	/** The place of the id numbered k; null while each id's number is its place. */
	#at: Int32Array | null = null
	/** Whether an id repeats: then nothing is taken over from this list. */
	#repeats = false

	constructor(ids: readonly string[], from?: { places: Places; change: Change }) {
		this.#ids = ids
		this.#book = (from && this.#takeOver(from.places, from.change)) ?? this.#fresh()
	}
	#fresh(): Book {
		const ids = this.#ids
		const number = new Map<string, number>()
		for (let i = 0; i < ids.length; i++) number.set(ids[i], i)
		if (number.size !== ids.length) {
			// An id repeats: its first place is the one.
			this.#repeats = true
			for (let i = ids.length - 1; i >= 0; i--) number.set(ids[i], i)
		}
		this.#at = null
		return { number, owner: this, next: ids.length }
	}
	#takeOver(was: Places, c: Change): Book | null {
		const book = was.#book
		const ids = this.#ids
		// Numbers no longer in use add up: past twice the rows, new ones are given out.
		if (was.#repeats || book.owner !== was || book.next + c.came.length > 2 * ids.length + 1024) return null
		const before = was.#ids
		const moved = new Map<string, number>()
		for (const i of c.gone) {
			const id = before[i]
			moved.set(id, book.number.get(id)!)
			book.number.delete(id)
		}
		const at = new Int32Array(book.next + c.came.length).fill(-1)
		const to = placesAfter(c, before.length, ids.length)
		if (was.#at) for (let k = 0; k < book.next; k++) at[k] = was.#at[k] < 0 ? -1 : to[was.#at[k]]
		else at.set(to)
		for (const i of c.came) {
			const id = ids[i]
			if (book.number.has(id)) {
				// An id that's there already: this list's Map is made from the start, and so is the other's.
				book.owner = this
				return null
			}
			const k = moved.get(id) ?? book.next++
			book.number.set(id, k)
			at[k] = i
		}
		book.owner = this
		this.#at = at
		return book
	}
	/** Covers `ids` now: these with more after them (`grown`). */
	grow(ids: readonly string[]): this {
		const own = this.#own()
		const from = this.#ids.length
		this.#ids = ids
		if (this.#at) {
			// Longer than the numbers given out, when an id that moved kept its own.
			const at = new Int32Array(Math.max(this.#at.length, own.next + ids.length - from)).fill(-1)
			at.set(this.#at)
			this.#at = at
		}
		for (let i = from; i < ids.length; i++) {
			if (own.number.has(ids[i])) {
				// Its number is still used up, so each number stays its place.
				this.#repeats = true
				own.next++
				continue
			}
			if (this.#at) this.#at[own.next] = i
			own.number.set(ids[i], own.next++)
		}
		return this
	}
	#own(): Book {
		if (this.#book.owner !== this) this.#book = this.#fresh()
		return this.#book
	}
	get(id: string): number | undefined {
		const k = this.#own().number.get(id)
		return k === undefined || !this.#at ? k : this.#at[k]
	}
	has(id: string): boolean {
		return this.#own().number.has(id)
	}
	/** How many ids there are, each counted once. */
	get size(): number {
		return this.#own().number.size
	}
	/** Whether each id is there once, so its place is the only one. */
	get once(): boolean {
		this.#own()
		return !this.#repeats
	}
}
/** Lists handed out, and the one of its owner's each is a copy of. */
const owned = new WeakMap<readonly string[], readonly string[]>()
/**
 * A copy of a source's own list of ids to hand out: what's kept for the list serves the copy, and
 * someone sorting or changing the copy leaves the source's as it is. `was`: the copy before it.
 */
export function handOut(ids: readonly string[], was?: { ids: readonly string[]; list: string[] }): string[] {
	const list = copied(ids.slice(), ids)
	owned.set(list, ids)
	return was && grownFrom(ids) === was.ids ? (grown(was.list, list) as string[]) : (list as string[])
}
/** The lists apps keep themselves, each with a copy of what it held when it was last read. */
const asRead = new WeakMap<readonly string[], readonly string[]>()
/**
 * An app's own list of rows as it is now: it may change it in place (Svelte state, or a list it says
 * it changed), and what's kept for a list goes by which list it is. The same copy while it holds the
 * same; one that never changes in place (the kit's own, or one `grown`) is itself.
 */
function asItIs(rows: readonly string[]): readonly string[] {
	if (steadyVersion(rows) || isGrown(rows)) return rows
	const was = asRead.get(rows)
	// Every one is read, so what's worked out from Svelte state is worked out again when any changes.
	const now = rows.slice()
	if (was && was.length === now.length && now.every((id, i) => id === was[i])) return was
	asRead.set(rows, now)
	return now
}
/** A source's ids as they are, whatever became of the list it handed out. Not to be handed on. */
export const idsOf = (source: DataSource): readonly string[] => {
	const { rows } = source
	return owned.get(rows) ?? asItIs(rows)
}
/** The list one handed out is a copy of, or the list itself. */
export const ownList = (rows: readonly string[]): readonly string[] => owned.get(rows) ?? rows
/** Each id's place in `rows` (the first, should one repeat), made once per array. */
export function positionsOf(rows: readonly string[]): Places {
	rows = owned.get(rows) ?? rows
	let at = positions.get(rows)
	if (at) return at
	const from = grewFrom(rows, positions)
	const v = steadyVersion(rows)
	if (from) {
		// Taken over, not copied: the array it grew from is read again from scratch if it's ever asked for.
		at = from.was.grow(rows)
		positions.delete(from.before)
	} else {
		const was = v && lastPlaces(v)
		at = new Places(rows, was)
	}
	positions.set(rows, at)
	if (v) placesAt.set(v, at)
	return at
}
/** Each id's place in `rows`, each there once, when it costs little to know: made already, or for the version before. */
export function placesKnown(rows: readonly string[]): Places | undefined {
	rows = owned.get(rows) ?? rows
	// One an app keeps itself may have been put in another order since.
	if (!steadyVersion(rows)) return undefined
	for (let v = steadyVersion(rows)?.from; v && !positions.has(rows); v = v.from) if (placesAt.has(v)) break; else if (!v.from) return undefined
	if (!positions.has(rows) && !steadyVersion(rows)?.from) return undefined
	const at = positionsOf(rows)
	return at.once ? at : undefined
}
/** The Places of a version of a source's rows, for the next one to take over. */
const placesAt = new WeakMap<Version, Places>()
/** The nearest version's Places before `v`, and what changed since. */
function lastPlaces(v: Version): { places: Places; change: Change } | undefined {
	for (let a = v.from; a; a = a.from) {
		const places = placesAt.get(a)
		if (!places) continue
		placesAt.delete(a)
		const change = changeSince(a, v)
		return change ? { places, change } : undefined
	}
	return undefined
}

/**
 * A column's distinct values, and what's worked out from each of them, once: a search's text, their
 * order in a sort, the filters each passes. Shared by the versions of a column made from one another
 * (`grown`, `changed`): a value's slot never changes and new ones go at the end, so an edit costs the
 * values it brings. Values no row holds any more stay until as many have come as it started with;
 * then the column is read afresh.
 */
export type Vocab = {
	distinct: Value[]
	prim: Map<unknown, number>
	obj: Map<unknown, number>
	/** What each list or object among them held as it was read, by slot. */
	held: Held[]
	/** How many values it was made with. */
	born: number
	/** The day and time zone it was read under: a date's text and place in an order can depend on them. */
	clock: string
	/** The newest version of the column that reads it, the only one another version is made from. */
	last: Dict | null
	/** Two values read as one here that aren't quite (0 and -0): which one a slot holds then depends on which came first. Or one is the app's Svelte state, which can change at any time. Nothing is carried over. */
	odd: boolean
	/** Whether a list or an object among them was seen to have been changed in place: nothing goes on from here. */
	moved: boolean
	/** The query (`startRun`) they were last looked over in. */
	run: number
	/** The distinct values as a search reads them, for one state of the field's settings. */
	text?: { key: string; text: string[] }
	/** Whether each value holds the last search: 0 not tested yet, 1 holds it, 2 doesn't. */
	match?: { key: string; q: string; memo: Uint8Array }
	/** What a sort, a filter or a calculation keeps here (core/query, core/summary), by name. */
	kept: Map<string, unknown>
}
/**
 * A column's distinct values (`distinct`) and each row's among them (`slot[i]`). `distinct` can hold
 * more values than the column does: those of versions made after it, and those edited away.
 */
export type Dict = {
	slot: Int32Array
	distinct: Value[]
	vocab: Vocab
	/** Whether `distinct` is just the column's values, in the order they first show (one read from the start, or grown from one). */
	plain: boolean
	version: Version | null
	/** What of the vocab's this column has taken up (SORTED, SEARCHED). */
	used: number
}

/** Equal values (they're JSON: text, numbers, lists of ids) get one key. */
export const valueKey = (v: Value): unknown =>
	v !== null && typeof v === 'object' ? (Array.isArray(v) && v.every((x) => typeof x === 'string') ? `a${v.join('\u0000')}` : `j${JSON.stringify(v)}`) : v

const dicts = new WeakMap<readonly Value[], Dict>()
/** A grown column's dict and the one it grew from, held weakly (as `bases`). */
const dictBases = new WeakMap<Dict, WeakRef<Dict>>()
/**
 * The dict `d` grew from: its distinct values are the start of `d`'s, in the same slots, so what
 * was worked out per slot for it (lowercased text, ranks, a search's matches) holds for `d` too.
 */
export const dictGrewFrom = (d: Dict): Dict | undefined => dictBases.get(d)?.deref()

/** The most parts of a value kept beside its key, which costs less to compare: a list of tags, not a page of text. */
const SHORT = 24
/** A value's slot in a vocab, a new one when it's new there. */
function slotOf(o: Vocab, v: Value): number {
	const object = v !== null && typeof v === 'object'
	const k = object ? valueKey(v) : v
	const map = object ? o.obj : o.prim
	let s = map.get(k)
	if (s === undefined) {
		map.set(k, (s = o.distinct.push(v) - 1))
		if (object) o.held[s] = heldIn(v, SHORT)
		if (Object.is(v, -0) || (object && Array.isArray(v) && v.some((x) => typeof x === 'string' && x.includes('\u0000')))) o.odd = true
	} else if (Object.is(v, -0) || (object && Array.isArray(v) && v.length !== (o.distinct[s] as unknown[]).length)) o.odd = true
	if (object && isState(v)) o.odd = true
	return s
}
const newVocab = (): Vocab => ({ distinct: [], prim: new Map(), obj: new Map(), held: [], born: 0, clock: clockKey(), last: null, odd: false, moved: false, run: 0, kept: new Map() })

/** The column's distinct values, made once per column array (one made from another adds its new values to the ones there). */
export function dictOf(values: readonly Value[]): Dict {
	lookOver(values)
	return readOf(values)
}
/** The columns asked for their distinct values. */
const asked = new WeakSet<readonly Value[]>()
/**
 * A column is read at the first ask, and says what its rows' lists and objects hold by then: when one
 * has been changed in place since what's kept was read, nothing of that is used.
 */
function lookOver(values: readonly Value[]): void {
	if (asked.has(values)) return
	asked.add(values)
	if (objectsStand(values, null)) return
	dicts.delete(values)
	startsOver(values)
}
function readOf(values: readonly Value[]): Dict {
	const had = dicts.get(values)
	if (had) return had
	const n = values.length
	const from = grewFrom(values, dicts)
	const version = steadyVersion(values) ?? null
	const d = (from && asked.has(from.before) && grownDict(from.was, values, version)) || (version && changedDict(values, version)) || readDict(values, n, version)
	dicts.set(values, d)
	return d
}
/** A column's dict with only its own values, in the order they first show: for what depends on that order. */
export function plainDictOf(values: readonly Value[]): Dict {
	let d = dictOf(values)
	if (!d.plain) dicts.set(values, (d = readDict(values, values.length, d.version)))
	return d
}
function readDict(values: readonly Value[], n: number, version: Version | null): Dict {
	const vocab = newVocab()
	const slot = new Int32Array(n)
	const { prim, distinct } = vocab
	for (let i = 0; i < n; i++) {
		const v = values[i]
		// Most values are plain, and most of those are seen before or new to the column: one look, or a look and a note.
		if ((v !== null && typeof v === 'object') || v === 0) {
			slot[i] = slotOf(vocab, v)
			continue
		}
		let s = prim.get(v)
		if (s === undefined) prim.set(v, (s = distinct.push(v) - 1))
		slot[i] = s
	}
	vocab.born = distinct.length
	const d: Dict = { slot, distinct, vocab, plain: true, version, used: 0 }
	vocab.last = d
	if (version) vocabAt.set(version, vocab)
	return d
}
/** A grown column's: the values before keep their slots, and the new ones' go after. */
function grownDict(was: Dict, values: readonly Value[], version: Version | null): Dict | null {
	// Taken over, not copied (a copy a part costs the whole column): one dict grows from another.
	const vocab = was.vocab
	if (vocab.last !== was) return null
	const slot = new Int32Array(values.length)
	slot.set(was.slot)
	for (let i = was.slot.length; i < values.length; i++) slot[i] = slotOf(vocab, values[i])
	vocab.born = Math.max(vocab.born, vocab.distinct.length)
	const d: Dict = { slot, distinct: vocab.distinct, vocab, plain: was.plain, version, used: was.used }
	vocab.last = d
	if (version) vocabAt.set(version, vocab)
	dictBases.set(d, new WeakRef(was))
	return d
}
/** The vocab a version of a column was read with. */
const vocabAt = new WeakMap<Version, Vocab>()
/** A changed column's: the rows still there keep their slots, and only the changed ones are read. */
function changedDict(values: readonly Value[], version: Version): Dict | null {
	for (let a = version.from; a; a = a.from) {
		const vocab = vocabAt.get(a)
		if (!vocab) continue
		vocabAt.delete(a)
		const was = vocab.last
		if (!was || was.version !== a || vocab.odd || vocab.moved || vocab.clock !== clockKey() || vocab.distinct.length > 2 * vocab.born + 1024) return null
		const change = changeSince(a, version)
		if (!change) return null
		const slot = carryInts(was.slot, change, values.length, (i) => slotOf(vocab, values[i]))
		if (vocab.odd) return null
		const d: Dict = { slot, distinct: vocab.distinct, vocab, plain: false, version, used: 0 }
		vocab.last = d
		vocabAt.set(version, vocab)
		return d
	}
	return null
}

/**
 * Whether the lists and objects at these places (null: all) still say what they did when the column's
 * distinct values were read: one can have been changed in place. True when they weren't read.
 */
export function objectsStand(values: readonly Value[], places: ArrayLike<number> | null): boolean {
	let vocab = dicts.get(values)?.vocab
	for (let v = steadyVersion(values); v && !vocab; v = v.from ?? undefined) vocab = vocabAt.get(v)
	if (!vocab?.obj.size) return true
	if (vocab.moved) return false
	const { slot, distinct, vocab: now } = readOf(values)
	const stands = (v: Value, s: number) => holdsStill(v, now.held[s]) || now.obj.get(valueKey(v)) === s
	const seen = new Uint8Array(distinct.length)
	const n = places ? places.length : values.length
	for (let k = 0; k < n; k++) {
		const i = places ? places[k] : k
		const v = values[i]
		if (v === null || typeof v !== 'object') continue
		const s = slot[i]
		// Rows that say the same share the first one's list or object, which can have been changed for all of them.
		if (!seen[s] && ((seen[s] = 1), !stands(distinct[s], s))) return false
		if (v !== distinct[s] && !stands(v, s)) return false
	}
	if (!places) now.run = run
	return true
}
let run = 1
/** A query starts. Nothing of the app's runs within one, so each column's lists and objects are looked over once in it. */
export const startRun = (): void => void run++
/** Whether the lists and objects among a column's distinct values still say what they did: `all`, or only the short ones, which cost little to look at. */
export function standing({ distinct, vocab, version }: Dict, all = false): boolean {
	if (vocab.moved) return false
	if (vocab.run === run) return true
	for (const s of vocab.obj.values()) {
		const held = vocab.held[s]
		if ((!held && !all) || holdsStill(distinct[s], held) || vocab.obj.get(valueKey(distinct[s])) === s) continue
		vocab.moved = true
		// Nor does anything kept for the columns before this one.
		if (version) version.from = null
		return false
	}
	if (all) vocab.run = run
	return true
}
/**
 * Takes up what's kept with the values to sort or to search by (`what`) for this column, at its first
 * ask: from then on it serves as long as the column does. False, and none is left, when a list or an
 * object has been changed in place.
 */
export function takeUp(d: Dict, what: typeof SORTED | typeof SEARCHED): boolean {
	if (d.used & what) return true
	d.used |= what
	if (standing(d, true)) return true
	if (what === SORTED) d.vocab.kept.delete('ranks')
	else d.vocab.text = d.vocab.match = undefined
	return false
}

/**
 * What a field's values read as and sort by depends on, besides the values: its settings (options,
 * formats, unit), as one string. Null for a ref, whose text is the names a resolver gives, and an
 * app's kind, whose format is its own: neither can be kept with the column.
 */
export function settingsKey(f: Field): string | null {
	return f.type === 'ref' || f.kind !== undefined ? null : settingsText(f)
}

/**
 * The distinct values as a search reads them, lowercased. Kept with the column while the field's
 * settings stay the same (`settingsKey`, which a view reading this in a derived wakes for); worked
 * out afresh for a ref or a kind, whose text can change with nothing here changing.
 */
export function lowerTextOf(d: Dict, f: Field, source: DataSource): (s: number) => string {
	const key = settingsKey(f)
	takeUp(d, SEARCHED)
	let kept = key === null ? undefined : d.vocab.text
	if (!kept || kept.key !== key) {
		kept = { key: key ?? '', text: new Array<string>(d.distinct.length) }
		if (key !== null) d.vocab.text = kept
	}
	const out = kept.text
	return (s) => {
		let t = out[s]
		if (t === undefined) out[s] = t = formatValue(d.distinct[s], f, source.kinds).toLowerCase()
		return t
	}
}
