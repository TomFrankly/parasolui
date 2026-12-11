/**
 * What grouping notes about where each row went (makeGroups in query.ts), so a grouped view's
 * lists and places cost passes over numbers instead of a Set or Map of every id on each part of
 * rows coming in parts. Covers a row's place in a group, the rows each once (a multi-choice puts a
 * row in several groups), and a row's place in a list built from the groups. Rows are found by the
 * source's own index of ids (positionsOf), which carries over as rows come in parts. The notes grow
 * with the rows: a part adds its rows' places to them, and a group's rows grown from the ones
 * before read the same notes, each to its own length. Inside the package only: core/index.ts
 * doesn't export it.
 */
import { positionsOf } from './columns'

/**
 * Where each row of `ids` went when a view's rows were grouped: by its place in `ids`, its first
 * group (a number) and place in it, and a chain of any more (-1 ends it).
 */
export class GroupNotes {
	ids: readonly string[]
	#group: Int32Array
	#at: Int32Array
	#more: Int32Array | null = null
	readonly #moreGroup: number[] = []
	readonly #moreAt: number[] = []
	readonly #next: number[] = []
	/** Each group's rows' places in `ids`, in the group's order, by its number: a group's rows array reads as many as it holds. */
	readonly places: number[][] = []

	constructor(ids: readonly string[]) {
		this.ids = ids
		this.#group = new Int32Array(ids.length).fill(-1)
		this.#at = new Int32Array(ids.length)
	}

	/** Covers `ids` now, rows added to the end of those it covered. */
	grow(ids: readonly string[]) {
		this.ids = ids
		const has = this.#group.length
		if (ids.length <= has) return
		const room = Math.max(ids.length, has * 2)
		const widen = (a: Int32Array, blank: number) => {
			const b = new Int32Array(room)
			if (blank) b.fill(blank, a.length)
			b.set(a)
			return b
		}
		this.#group = widen(this.#group, -1)
		this.#at = widen(this.#at, 0)
		if (this.#more) this.#more = widen(this.#more, -1)
	}

	/** A new group: its number. */
	group(): number {
		this.places.push([])
		return this.places.length - 1
	}

	/** Group g's rows are now `rows`: what's noted for g holds for it, to its length. */
	name(rows: readonly string[], g: number) {
		notesIn.set(rows, { notes: this, g })
	}

	/** Notes that the row at place `i` of `ids` goes into group g, whose rows number `n` before it. */
	add(g: number, n: number, i: number) {
		if (this.#group[i] < 0) {
			this.#group[i] = g
			this.#at[i] = n
		} else {
			const more = (this.#more ??= new Int32Array(this.#group.length).fill(-1))
			this.#moreGroup.push(g)
			this.#moreAt.push(n)
			this.#next.push(more[i])
			more[i] = this.#moreGroup.length - 1
		}
		this.places[g].push(i)
	}

	/** Where the row at place `i` of `ids` is in group g's first `n` rows, -1 when it isn't there. */
	placeIn(g: number, n: number, i: number): number {
		if (i >= this.#group.length) return -1
		if (this.#group[i] === g) return this.#at[i] < n ? this.#at[i] : -1
		if (!this.#more) return -1
		for (let e = this.#more[i]; e >= 0; e = this.#next[e]) if (this.#moreGroup[e] === g) return this.#moreAt[e] < n ? this.#moreAt[e] : -1
		return -1
	}
}

/** Each group's rows, to what was noted as they were grouped and the group's number there. */
const notesIn = new WeakMap<readonly string[], { notes: GroupNotes; g: number }>()
/**
 * A list made from groups: each row's first place in it, by its place in `ids` (-1: not in it), for
 * onceIn's; for rowsOf's, the groups it was made of, each with where its rows start in it.
 */
const placesIn = new WeakMap<readonly string[], { ids: readonly string[]; at: Int32Array } | { notes: GroupNotes; groups: { g: number; n: number; start: number }[] }>()

/** Where `id` is in a list made from groups (onceIn, rowsOf), -1 when it isn't; undefined for any other list. */
export function placeInList(list: readonly string[]): ((id: string) => number) | undefined {
	const p = placesIn.get(list)
	if (!p) return undefined
	if ('at' in p) {
		const of = positionsOf(p.ids)
		return (id) => {
			const i = of.get(id)
			return i === undefined || i >= p.at.length ? -1 : p.at[i]
		}
	}
	// Its first place: in the first group it's in (a row is in few), at once.
	const of = positionsOf(p.notes.ids)
	return (id) => {
		const i = of.get(id)
		if (i === undefined) return -1
		for (const { g, n, start } of p.groups) {
			const j = p.notes.placeIn(g, n, i)
			if (j >= 0) return start + j
		}
		return -1
	}
}

/**
 * Where `id` is in a group's `rows` (-1 if it isn't), as `rows.indexOf` would say but at once: from
 * what grouping noted, else from an index of `rows` made once.
 */
export function placeInGroup(rows: readonly string[], id: string): number {
	const w = notesIn.get(rows)
	if (!w) return positionsOf(rows).get(id) ?? -1
	const i = positionsOf(w.notes.ids).get(id)
	return i === undefined ? -1 : w.notes.placeIn(w.g, rows.length, i)
}

type Group = { rows: string[]; collapsed?: boolean }

/** The notes the groups with rows share: undefined when none has rows, null when one wasn't noted (or they differ). */
function notesOf(groups: readonly Group[]): GroupNotes | null | undefined {
	let notes: GroupNotes | undefined
	for (const g of groups) {
		if (!g.rows.length) continue
		const n = notesIn.get(g.rows)
		if (!n || (notes && n.notes !== notes)) return null
		notes = n.notes
	}
	return notes
}

/** Each group's places in the notes' `ids`, as many as its rows. */
const placesOf = (notes: GroupNotes, g: Group): number[] | undefined => {
	const n = g.rows.length ? notesIn.get(g.rows) : undefined
	return n && notes.places[n.g]
}

/**
 * The groups' rows one after another, as `groups.flatMap((g) => g.rows)`, with where each group
 * starts in them noted for placeOf (a pass over the groups, not the rows). A row in two groups shows twice.
 */
export function rowsOf(groups: readonly Group[]): string[] {
	// A loop into an array of the right length: flatMap over a hundred thousand rows costs several times as much.
	let total = 0
	for (const g of groups) total += g.rows.length
	const out: string[] = new Array(total)
	let at = 0
	for (const g of groups) for (const id of g.rows) out[at++] = id
	const notes = notesOf(groups)
	if (notes) {
		let start = 0
		const list: { g: number; n: number; start: number }[] = []
		for (const g of groups) {
			const n = g.rows.length ? notesIn.get(g.rows) : undefined
			if (n) list.push({ g: n.g, n: g.rows.length, start })
			start += g.rows.length
		}
		placesIn.set(out, { notes, groups: list })
	}
	return out
}

const once = { shown: new WeakMap<readonly Group[], string[]>(), all: new WeakMap<readonly Group[], string[]>() }

/**
 * The groups' rows, each once where it first shows (a multi-choice puts a row in several groups),
 * leaving out folded groups when `shown`, with each row's place in them noted for placeOf.
 * Undefined when grouping noted nothing for them. Worked out once per list of groups.
 */
export function onceIn(groups: readonly Group[], shown: boolean): string[] | undefined {
	const kept = (shown ? once.shown : once.all).get(groups)
	if (kept) return kept
	const notes = notesOf(groups)
	if (notes === null) return undefined
	const out: string[] = []
	if (notes) {
		const at = new Int32Array(notes.ids.length).fill(-1)
		for (const g of groups) {
			if (shown && g.collapsed) continue
			const places = placesOf(notes, g)
			if (!places) continue
			for (let j = 0; j < g.rows.length; j++) {
				const i = places[j]
				if (at[i] < 0) {
					at[i] = out.length
					out.push(g.rows[j])
				}
			}
		}
		placesIn.set(out, { ids: notes.ids, at })
	}
	;(shown ? once.shown : once.all).set(groups, out)
	return out
}
