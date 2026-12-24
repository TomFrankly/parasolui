/**
 * A summary under a column: a count, a sum, a range. Each kind says which field types it suits.
 * A field kind (./kinds) can offer its own list for its columns (`summaries`).
 */
import type { DataSource, Field, Value } from './model'
import type { FieldKinds, KindDefs } from './kinds'
import { formatValue, isEmpty, typeOf } from './types'
import { dictOf, positionsOf, valuesFor, type Dict } from './columns'
import { steadyVersion } from './changes'
import { placesOfRows } from './places'
import { clockKey } from './relative-dates'

export type SummaryKind = {
	id: string
	label: string
	/** Whether a field's columns offer it. `kinds`: the source's field kinds, to read the field's definition through. */
	suits: (f: Field, kinds?: KindDefs) => boolean
	run: (vals: Value[], f: Field, kinds?: KindDefs) => string
	/**
	 * The summary as a value to order groups by (a number, or text that sorts), null for nothing to
	 * summarize. Parasol UI's own summaries don't need it; a field kind's own does, to be a group order.
	 */
	value?: (vals: Value[], f: Field) => number | string | null
}

const nums = (vals: Value[]) => vals.filter((v): v is number => typeof v === 'number')
const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 })
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–')
/** The least and greatest of many numbers: a loop, as spreading them into Math.min overflows the stack past ~100k. */
const least = (n: number[]) => n.reduce((a, b) => (b < a ? b : a), Infinity)
const most = (n: number[]) => n.reduce((a, b) => (b > a ? b : a), -Infinity)
const dates = (vals: Value[]) => vals.filter((v): v is string => typeof v === 'string' && !!v).sort()

export const SUMMARIES: SummaryKind[] = [
	{ id: 'count', label: 'Count', suits: () => true, run: (v) => v.length.toLocaleString() },
	{ id: 'filled', label: 'Filled', suits: (f) => f.type !== 'checkbox', run: (v) => v.filter((x) => !isEmpty(x)).length.toLocaleString() },
	{ id: 'empty', label: 'Empty', suits: (f) => f.type !== 'checkbox', run: (v) => v.filter(isEmpty).length.toLocaleString() },
	{ id: 'filled%', label: 'Percent filled', suits: (f) => f.type !== 'checkbox', run: (v) => pct(v.filter((x) => !isEmpty(x)).length, v.length) },
	{ id: 'unique', label: 'Unique', suits: (f) => f.type !== 'checkbox' && f.type !== 'image', run: (v) => new Set(v.filter((x) => !isEmpty(x)).map((x) => JSON.stringify(x))).size.toLocaleString() },
	{ id: 'checked', label: 'Checked', suits: (f) => f.type === 'checkbox', run: (v) => v.filter((x) => x === true).length.toLocaleString() },
	{ id: 'checked%', label: 'Percent checked', suits: (f) => f.type === 'checkbox', run: (v) => pct(v.filter((x) => x === true).length, v.length) },
	{ id: 'sum', label: 'Sum', suits: (f, kinds) => !!typeOf(f, kinds).numeric, run: (v) => fmt(nums(v).reduce((a, b) => a + b, 0)) },
	{ id: 'avg', label: 'Average', suits: (f, kinds) => !!typeOf(f, kinds).numeric, run: (v) => (nums(v).length ? fmt(nums(v).reduce((a, b) => a + b, 0) / nums(v).length) : '–') },
	{ id: 'min', label: 'Min', suits: (f, kinds) => !!typeOf(f, kinds).numeric, run: (v) => (nums(v).length ? fmt(least(nums(v))) : '–') },
	{ id: 'max', label: 'Max', suits: (f, kinds) => !!typeOf(f, kinds).numeric, run: (v) => (nums(v).length ? fmt(most(nums(v))) : '–') },
	{ id: 'earliest', label: 'Earliest', suits: (f) => f.type === 'date', run: (v, f, kinds) => (dates(v).length ? formatValue(dates(v)[0], f, kinds) : '–') },
	{ id: 'latest', label: 'Latest', suits: (f) => f.type === 'date', run: (v, f, kinds) => (dates(v).length ? formatValue(dates(v).at(-1)!, f, kinds) : '–') },
]

/** The summaries a field's columns offer: the ones that suit its type, or its kind's own list (FieldKindSpec.summaries). */
export function summariesFor(f: Field, kinds?: FieldKinds): SummaryKind[] {
	const usual = SUMMARIES.filter((k) => k.suits(f, kinds))
	return kinds?.of(f)?.summaries?.(usual) ?? usual
}

export function summarize(s: DataSource, rows: string[], f: Field, kind: string): string {
	const k = summariesFor(f, s.kinds).find((x) => x.id === kind)
	if (!k) return ''
	// Count needs no values: reading every row's would redraw it on any edit to any row.
	if (k.id === 'count') return rows.length.toLocaleString()
	const t = SUMMARIES.includes(k) ? tallyOf(s, rows, f) : null
	if (!t) return k.run(valuesOf(s, rows, f), f, s.kinds)
	const n = rows.length
	const none = '–'
	const day = (v: string | null) => (v === null ? none : formatValue(v, f, s.kinds))
	switch (k.id) {
		case 'filled': return t.filled().toLocaleString()
		case 'empty': return (n - t.filled()).toLocaleString()
		case 'filled%': return pct(t.filled(), n)
		case 'unique': return t.unique().toLocaleString()
		case 'checked': return t.checked().toLocaleString()
		case 'checked%': return pct(t.checked(), n)
		case 'sum': return fmt(t.sum())
		case 'avg': return t.numbers() ? fmt(t.sum() / t.numbers()) : none
		case 'min': return t.numbers() ? fmt(t.least()) : none
		case 'max': return t.numbers() ? fmt(t.most()) : none
		case 'earliest': return day(t.first())
		case 'latest': return day(t.last())
	}
	return k.run(valuesOf(s, rows, f), f, s.kinds)
}

/** Whether a column says what its cells do: nothing changes it in place, and a formula's was worked out today. */
function holds(col: readonly Value[]): boolean {
	const v = steadyVersion(col)
	return !!v && (v.day === undefined || v.day === clockKey())
}
/**
 * Some rows' values of a field: from its column when nothing can change that in place (deep rows
 * can, and reading each `cell` wakes for it), else a `cell` each.
 */
function valuesOf(s: DataSource, rows: string[], f: Field): Value[] {
	const col = s.column?.(f.id)
	return col && holds(col) && positionsOf(s.rows).once ? valuesFor(s, rows, f.id) : rows.map((r) => s.cell(r, f.id).value)
}

/** What a column's distinct values are, for every calculation on it: kept with them, and added to as they are. */
type Facts = { num: Float64Array; kind: Uint8Array; done: number }
const BLANK = 1
const NUMBER = 2
const DATED = 4
const TICKED = 8
/** One that isn't told apart from another value by being another value: its JSON says. */
const ODD = 16
function factsOf(d: Dict): Facts {
	const n = d.distinct.length
	let k = d.vocab.kept.get('facts') as Facts | undefined
	if (!k) d.vocab.kept.set('facts', (k = { num: new Float64Array(n), kind: new Uint8Array(n), done: 0 }))
	if (k.kind.length < n) {
		const room = Math.max(n, k.kind.length * 1.5) | 0
		const num = new Float64Array(room)
		const kind = new Uint8Array(room)
		num.set(k.num)
		kind.set(k.kind)
		k.num = num
		k.kind = kind
	}
	for (; k.done < n; k.done++) {
		const v = d.distinct[k.done]
		const number = typeof v === 'number'
		if (number) k.num[k.done] = v
		k.kind[k.done] = (isEmpty(v) ? BLANK : 0) | (number ? NUMBER : 0) | (typeof v === 'string' && v ? DATED : 0) | (v === true ? TICKED : 0) | ((number && !Number.isFinite(v)) || (typeof v === 'object' && v !== null) ? ODD : 0)
	}
	return k
}

/**
 * Some rows' values of a field, counted: how many rows hold each distinct value. Every calculation
 * is worked out from that, and it's kept with the list of rows while the column is the same one, so
 * several calculations on a column, or one asked again, count once.
 */
class Tally {
	#counts: Int32Array
	#facts: Facts
	constructor(readonly d: Dict, private places: ArrayLike<number> | null, private n: number) {
		const counts = new Int32Array(d.distinct.length)
		const { slot } = d
		if (places) for (let k = 0; k < n; k++) counts[slot[places[k]]]++
		else for (let k = 0; k < n; k++) counts[slot[k]]++
		this.#counts = counts
		this.#facts = factsOf(d)
	}
	/** How many rows hold a value of this kind. */
	#many(how: number): number {
		let n = 0
		const { kind } = this.#facts
		for (let s = 0; s < this.#counts.length; s++) if (kind[s] & how) n += this.#counts[s]
		return n
	}
	filled = () => this.n - this.#many(BLANK)
	checked = () => this.#many(TICKED)
	numbers = () => this.#many(NUMBER)
	unique(): number {
		let n = 0
		const odd = new Set<string>()
		const { kind } = this.#facts
		for (let s = 0; s < this.#counts.length; s++) {
			if (!this.#counts[s] || kind[s] & BLANK) continue
			if (kind[s] & ODD) odd.add(JSON.stringify(this.d.distinct[s]))
			else n++
		}
		return n + odd.size
	}
	#sum: number | null = null
	/** The numbers added up as the rows come: a decimal rounds by what's added before it, so another order can give another sum. */
	sum(): number {
		if (this.#sum !== null) return this.#sum
		const { num, kind } = this.#facts
		let whole = true
		let sum = 0
		let size = 0
		for (let s = 0; s < this.#counts.length && whole; s++) {
			if (!(kind[s] & NUMBER) || !this.#counts[s]) continue
			whole = Number.isInteger(num[s])
			sum += num[s] * this.#counts[s]
			size += Math.abs(num[s]) * this.#counts[s]
		}
		// Whole numbers this small add up the same in any order.
		if (whole && size <= Number.MAX_SAFE_INTEGER) return (this.#sum = sum)
		sum = 0
		const { slot } = this.d
		const { places, n } = this
		// What isn't a number is 0 here, which adds nothing.
		if (places) for (let k = 0; k < n; k++) sum += num[slot[places[k]]]
		else for (let k = 0; k < n; k++) sum += num[slot[k]]
		return (this.#sum = sum)
	}
	#each(how: number, take: (v: Value) => void) {
		const { kind } = this.#facts
		for (let s = 0; s < this.#counts.length; s++) if (this.#counts[s] && kind[s] & how) take(this.d.distinct[s])
	}
	least(): number {
		let a = Infinity
		this.#each(NUMBER, (b) => { if ((b as number) < a) a = b as number })
		return a
	}
	most(): number {
		let a = -Infinity
		this.#each(NUMBER, (b) => { if ((b as number) > a) a = b as number })
		return a
	}
	/** The first text in order, as a sort of them all would have it; null for none. */
	first(): string | null {
		let a: string | null = null
		this.#each(DATED, (b) => { if (a === null || (b as string) < a) a = b as string })
		return a
	}
	last(): string | null {
		let a: string | null = null
		this.#each(DATED, (b) => { if (a === null || (b as string) > a) a = b as string })
		return a
	}
}
/** How many columns' counts a list of rows keeps. */
const TALLIES = 32
const tallies = new WeakMap<readonly string[], Map<string, Tally>>()
/** The rows' values of a field, counted; null when it isn't known where the rows are in the column, or the column can change in place. */
function tallyOf(s: DataSource, rows: string[], f: Field): Tally | null {
	const col = s.column?.(f.id)
	if (!col || !holds(col)) return null
	const places = placesOfRows(rows, s.rows)
	// Two rows of one id read as one row by it.
	if (places === undefined || col.length !== s.rows.length || !positionsOf(s.rows).once) return null
	const d = dictOf(col)
	// 0 and -0 are one value there, and which a minimum shows depends on which comes first.
	if (d.vocab.odd) return null
	let kept = tallies.get(rows)
	if (!kept) tallies.set(rows, (kept = new Map()))
	let t = kept.get(f.id)
	if (t && t.d === d) return t
	kept.delete(f.id)
	kept.set(f.id, (t = new Tally(d, places, rows.length)))
	if (kept.size > TALLIES) kept.delete(kept.keys().next().value!)
	return t
}

/**
 * A summary as a value to order by: a number for counts, shares and arithmetic, a date string for
 * earliest/latest, null when there's nothing to summarize (so it sorts last). Groups use it to
 * order themselves by a summary of their rows.
 */
export function summaryValue(s: DataSource, rows: string[], f: Field, kind: string): number | string | null {
	const k = summariesFor(f, s.kinds).find((x) => x.id === kind)
	if (!k) return null
	if (kind === 'count' && !k.value) return rows.length
	const t = k.value ? null : tallyOf(s, rows, f)
	if (t) {
		const part = (a: number) => (rows.length ? a / rows.length : null)
		switch (kind) {
			case 'filled': return t.filled()
			case 'empty': return rows.length - t.filled()
			case 'filled%': return part(t.filled())
			case 'unique': return t.unique()
			case 'checked': return t.checked()
			case 'checked%': return part(t.checked())
			case 'sum': return t.sum()
			case 'avg': return t.numbers() ? t.sum() / t.numbers() : null
			case 'min': return t.numbers() ? t.least() : null
			case 'max': return t.numbers() ? t.most() : null
			case 'earliest': return t.first()
			case 'latest': return t.last()
		}
		return null
	}
	const v = valuesOf(s, rows, f)
	if (k.value) return k.value(v, f)
	const n = nums(v)
	const share = (a: number) => (v.length ? a / v.length : null)
	switch (kind) {
		case 'count': return v.length
		case 'filled': return v.filter((x) => !isEmpty(x)).length
		case 'empty': return v.filter(isEmpty).length
		case 'filled%': return share(v.filter((x) => !isEmpty(x)).length)
		case 'unique': return new Set(v.filter((x) => !isEmpty(x)).map((x) => JSON.stringify(x))).size
		case 'checked': return v.filter((x) => x === true).length
		case 'checked%': return share(v.filter((x) => x === true).length)
		case 'sum': return n.reduce((a, b) => a + b, 0)
		case 'avg': return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null
		case 'min': return n.length ? least(n) : null
		case 'max': return n.length ? most(n) : null
		case 'earliest': return dates(v)[0] ?? null
		case 'latest': return dates(v).at(-1) ?? null
	}
	return null
}
