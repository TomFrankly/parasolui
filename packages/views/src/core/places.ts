/**
 * Where each row of a list a view shows is, by its place in the source's rows: to look a row up in
 * the list, and to read a column for the list's rows, without a map of their ids. Inside the
 * package only, but for `placeOf` (core/query exports it).
 */
import { positionsOf } from './columns'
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
	if (!kept || kept.of !== of || kept.idx !== p?.idx) lookups.set(rows, (kept = { of, idx: p?.idx, at: placeOf(rows) }))
	return kept.at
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
