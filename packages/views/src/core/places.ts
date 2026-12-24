/**
 * Where each row of a list a view shows is, by its place in the source's rows: to look a row up in
 * the list, and to read a column for the list's rows, without a map of their ids. Inside the
 * package only, but for `placeOf` (core/query exports it).
 */
import type { DataSource, Field, Value } from './model'
import { idsOf, ownList, positionsOf, SURE, type Sure } from './columns'
import { steadyVersion } from './changes'
import { idsBehind, placeInList, placesBehind } from './group-places'

/** A view's rows that are some of its source's (filtered, sorted): the source's ids and where each row is in them. */
const picked = new WeakMap<readonly string[], { ids: readonly string[]; idx: Int32Array; at?: Int32Array }>()
/** Notes that `rows` are the rows of `ids` at `idx`. */
export function notePlaces(rows: readonly string[], ids: readonly string[], idx: Int32Array): void {
	const p = picked.get(rows)
	if (p?.ids !== ids || p.idx !== idx) picked.set(rows, { ids, idx })
}
/**
 * Where an id is in `rows` (-1 if it isn't), as `rows.indexOf` would say but at once. For a view's
 * rows from `arrange`, it's worked out from the source's own index of ids, which carries over as
 * rows come in parts (`grown`), and a typed array of places, so a new order (another part sorted
 * in) costs a pass over numbers, not a map of every id.
 */
export function placeOf(rows: readonly string[]): (id: string) => number {
	const p = picked.get(rows)
	// A list made from groups: from what was noted as it was made (core/group-places).
	const inList = placeInList(rows)
	if (inList) return inList
	if (!p) {
		// The map can be carried on to a longer array (`grown`): a place past these rows isn't in them.
		const at = positionsOf(rows)
		const n = rows.length
		return (id) => {
			const i = at.get(id)
			return i === undefined || i >= n ? -1 : i
		}
	}
	if (!p.at) {
		p.at = new Int32Array(p.ids.length).fill(-1)
		for (let k = 0; k < p.idx.length; k++) p.at[p.idx[k]] = k
	}
	const at = p.at
	const of = positionsOf(p.ids)
	return (id) => {
		const i = of.get(id)
		return i === undefined || i >= at.length ? -1 : at[i]
	}
}

const lookups = new WeakMap<readonly string[], { of: readonly string[]; idx: Int32Array | undefined; at: (id: string) => number }>()
/**
 * Where an id is in a list a view shows, as `rows.indexOf` would say but looked up: null when that
 * can't be told of the list (not one the query made, over rows that never change in place and hold
 * each id once), and only `indexOf` will do.
 */
export function placesIn(rows: readonly string[]): ((id: string) => number) | null {
	const p = picked.get(rows)
	const of = p?.ids ?? idsBehind(rows) ?? rows
	if (!steadyVersion(of) || !positionsOf(of).once) return null
	let kept = lookups.get(rows)
	if (!kept || kept.of !== of || kept.idx !== p?.idx) {
		const place = placeOf(rows)
		const n = p ? p.idx.length : (steadyVersion(rows)?.length ?? rows.length)
		// A list its caller has changed since is searched, as any other.
		const at = (id: string) => {
			const i = place(id)
			return (i < 0 ? rows.length === n : rows[i] === id) ? i : rows.indexOf(id)
		}
		lookups.set(rows, (kept = { of, idx: p?.idx, at }))
	}
	return kept.at
}

/** A list a view shows as it was handed out: the row at a place, and a row's place (-1 for none). */
export type Given = { at: (i: number) => string; place: (id: string) => number }
/** A list as it was handed out, whatever its caller has done to it since; null where `placesIn` is. */
export function asGiven(rows: readonly string[]): Given | null {
	if (!placesIn(rows)) return null
	const p = picked.get(rows)
	const behind = p ? undefined : idsBehind(rows)
	const ids = ownList(p?.ids ?? behind ?? rows)
	const at = p ? p.idx : behind && placesBehind(rows)
	return { at: at ? (i) => ids[at[i]] : (i) => ids[i], place: placeOf(rows) }
}
/** Whether a list is as it was handed out. */
export function asItWas(rows: readonly string[], { at }: Given): boolean {
	if (rows.length !== (picked.get(rows)?.idx.length ?? steadyVersion(rows)?.length ?? rows.length)) return false
	for (let i = 0; i < rows.length; i++) if (rows[i] !== at(i)) return false
	return true
}

/** Up to this many ids are searched for in a list that can't be looked up in, rather than a set made of it. */
export const FEW_ASKED = 8
/** Whether an id is in `rows`, when `asked` of them will be: looked up where it can be (`placesIn`), else searched for, or in a set made once when many are. */
export function isIn(rows: readonly string[], asked: number): (id: string) => boolean {
	const place = placesIn(rows)
	if (place) return (id) => place(id) >= 0
	if (asked <= FEW_ASKED) return (id) => rows.includes(id)
	let all: Set<string> | null = null
	return (id) => (all ??= new Set(rows)).has(id)
}
/** Where an id is in `rows`, as `indexOf` says it, looked up where it can be. */
export const placeIn = (rows: readonly string[], id: string): number => placesIn(rows)?.(id) ?? rows.indexOf(id)

/**
 * The places in `ids` (a source's rows) of a list a view shows, in the list's order: null when it's
 * `ids` itself, undefined when that isn't known of the list. Only over rows that never change in place.
 */
export function placesOfRows(rows: readonly string[], ids: readonly string[]): ArrayLike<number> | null | undefined {
	if (!steadyVersion(ids)) return undefined
	if (rows === ids) return null
	const p = picked.get(rows)
	if (p) return p.ids === ids ? p.idx : undefined
	return idsBehind(rows) === ids ? placesBehind(rows) : undefined
}

/**
 * Whether a list still says the rows of `ids` at `places`, in order. A list that was handed out can have been
 * sorted or changed by whoever got it, so it's looked over before it's given again or gone on from.
 */
export function isAt(rows: readonly string[], ids: readonly string[], places: ArrayLike<number>): boolean {
	if (rows.length !== places.length) return false
	for (let k = 0; k < places.length; k++) if (rows[k] !== ids[places[k]]) return false
	return true
}
/** Whether two lists say the same, in order. */
export function sameList(a: readonly string[], b: readonly string[]): boolean {
	if (a.length !== b.length) return false
	for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return false
	return true
}

/** A field's column and where some rows are in it (null: they're all of them, in order), when it says what each one's `cell` does. */
export function sureOf(s: DataSource & Sure, rows: string[], f: Field): { col: readonly Value[]; places: ArrayLike<number> | null } | null {
	const ids = idsOf(s)
	const places = !s[SURE] ? undefined : rows === s.rows ? null : placesOfRows(rows, ids)
	// A list handed out can have been changed since. And two rows of one id read as one row by it.
	if (places === undefined || !(places ? isAt(rows, ids, places) : sameList(rows, ids)) || !positionsOf(ids).once) return null
	const col = s[SURE]!(f, places)
	return col?.length === ids.length ? { col, places } : null
}
/** Some rows' values of a field, as each `cell` says them: from its column when that surely says the same. */
export function valuesOf(s: DataSource, rows: string[], f: Field): Value[] {
	const sure = sureOf(s, rows, f)
	return sure ? (sure.places ? Array.from(sure.places, (i) => sure.col[i]) : sure.col.slice()) : rows.map((r) => s.cell(r, f.id).value)
}
