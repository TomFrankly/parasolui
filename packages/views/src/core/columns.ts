/**
 * Reading a field over every row at once, for the query (sort, filter, search, group) and the
 * summaries: a source's column (DataSource.column) when it has one, else a `cell` per row, and what
 * the views work out from a column kept with it while it's the same array:
 *
 * - `dictOf`: the column's distinct values, and which one each row has (a slot per row). A filter
 *   tests, a search formats and a sort compares each distinct value once, however many rows share it.
 * - `positionsOf`: each row's place in the source's rows, to read a column for some rows.
 * - `lowerTextOf`: the distinct values as lowercased text, for a search, kept for the types whose
 *   text is their value's alone.
 */
import type { DataSource, Field, Value } from './model'
import { formatValue } from './types'

/** Every row's value of a field, in `source.rows`' order. */
export function columnOf(source: DataSource, field: string): readonly Value[] {
	return source.column?.(field) ?? source.rows.map((r) => source.cell(r, field).value)
}

const positions = new WeakMap<readonly string[], Map<string, number>>()
/** Each id's place in `rows` (the first, should one repeat), made once per array. */
export function positionsOf(rows: readonly string[]): Map<string, number> {
	let at = positions.get(rows)
	if (!at) {
		at = new Map()
		for (let i = rows.length - 1; i >= 0; i--) at.set(rows[i], i)
		positions.set(rows, at)
	}
	return at
}

/** A column's distinct values (`distinct`) and each row's among them (`slot[i]`). */
export type Dict = { slot: Int32Array; distinct: Value[] }

/** Equal values (they're JSON: text, numbers, lists of ids) get one key. */
export const valueKey = (v: Value): unknown =>
	v !== null && typeof v === 'object' ? (Array.isArray(v) && v.every((x) => typeof x === 'string') ? `a${v.join('\u0000')}` : `j${JSON.stringify(v)}`) : v

const dicts = new WeakMap<readonly Value[], Dict>()
/** The column's distinct values, made once per column array. */
export function dictOf(values: readonly Value[]): Dict {
	let d = dicts.get(values)
	if (d) return d
	const n = values.length
	const slot = new Int32Array(n)
	const distinct: Value[] = []
	const prim = new Map<unknown, number>()
	const obj = new Map<unknown, number>()
	for (let i = 0; i < n; i++) {
		const v = values[i]
		let s: number | undefined
		if (v !== null && typeof v === 'object') {
			const k = valueKey(v)
			s = obj.get(k)
			if (s === undefined) obj.set(k, (s = distinct.push(v) - 1))
		} else {
			s = prim.get(v)
			if (s === undefined) prim.set(v, (s = distinct.push(v) - 1))
		}
		slot[i] = s
	}
	dicts.set(values, (d = { slot, distinct }))
	return d
}

/**
 * Types whose text is their value's alone (not a field's options, a resolver's names or a kind's
 * format), so it can be kept with the column between searches.
 */
const PLAIN = new Set(['text', 'url', 'email', 'phone'])
export const plainText = (f: Field) => PLAIN.has(f.type) && f.kind === undefined

const lowered = new WeakMap<Dict, string[]>()
/**
 * The distinct values as a search reads them, lowercased. Kept with the column for plain text
 * (`plainText`); worked out afresh for the rest, whose text can change with nothing in the column
 * changing (an option renamed, a ref's thing renamed), so a view reading it in a derived wakes for that.
 */
export function lowerTextOf(d: Dict, f: Field, source: DataSource): (s: number) => string {
	const keep = plainText(f)
	let list = keep ? lowered.get(d) : undefined
	if (!list) {
		list = new Array<string>(d.distinct.length)
		if (keep) lowered.set(d, list)
	}
	const out = list
	return (s) => {
		let t = out[s]
		if (t === undefined) out[s] = t = formatValue(d.distinct[s], f, source.kinds).toLowerCase()
		return t
	}
}

/** Several rows' values of a field (for a summary of a group): from the column when the source has one. */
export function valuesFor(source: DataSource, rows: readonly string[], field: string): Value[] {
	if (!source.column) return rows.map((r) => source.cell(r, field).value)
	const col = source.column(field)
	const at = positionsOf(source.rows)
	return rows.map((r) => {
		const i = at.get(r)
		return i === undefined ? source.cell(r, field).value : col[i]
	})
}
