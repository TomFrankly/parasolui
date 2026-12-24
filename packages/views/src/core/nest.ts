/**
 * Sub-items nested by the rows' places in the source, kept from one ask to the next. What nesting is,
 * `nestResult` (./subitems) says, and this gives what it does: it goes over every row's id each time,
 * where here opening a parent walks the rows shown, and a value written or a row added goes over
 * numbers. Only over a source that says how its rows change (./changes), each id there once; for
 * any other, `nested` says null and nestResult does it. Inside the package only.
 */
import type { DataSource, Value } from './model'
import type { QueryResult, RowGroup } from './query'
import { parentId, type SubitemCount, type SubitemDisplay } from './subitems'
import { idsOf, columnOf, isGrown, positionsOf } from './columns'
import { changeSince, inPlace, placesAfter, runs, steadyVersion, union, type Version } from './changes'
import { isAt, notePlaces, placesOfRows, sameList } from './places'
import { onceRows } from './once-rows'
import { VIEW } from './kept'

export type Asked = {
	display: SubitemDisplay
	/** Whether a parent's sub-items show. */
	open: (row: string) => boolean
	/** The rows that passed the filters and the search, in order, by their places. */
	idx: Int32Array
	/** How far each of the source's rows got (./kept), null when nothing is left out. */
	stage: Uint8Array | null
	/** As nestResult's `parents` and `keepEmpty`. */
	parents: boolean
	keepEmpty: boolean
	/** Whether a row can be in several groups. */
	repeats: boolean
}

/** Each row's parent, by its place (-1: none, or one that isn't there), and what it was read from. */
type Parents = { ids: Version; col: Version; at: Int32Array }
const parentsBySource = new WeakMap<DataSource, Map<string, Parents>>()

function parentsOf(source: DataSource, field: string, ids: readonly string[]): Int32Array | null {
	const col = columnOf(source, field)
	const [iv, cv] = [steadyVersion(ids), steadyVersion(col)]
	if (!iv || !cv) return null
	const pos = positionsOf(ids)
	const known = (id: string) => pos.has(id)
	const read = (i: number) => {
		const p = parentId(col[i], known)
		return p === null ? -1 : pos.get(p)!
	}
	let all = parentsBySource.get(source)
	if (!all) parentsBySource.set(source, (all = new Map()))
	const was = all.get(field)
	let at = was?.ids === iv && was.col === cv ? was.at : was && carried(was, iv, cv, ids, col, read)
	// A list of parents can have been changed in place, and reads as it does now.
	if (at) for (let i = 0; at && i < at.length; i++) if (typeof col[i] === 'object' && col[i] && read(i) !== at[i]) at = null
	if (!at) {
		at = new Int32Array(ids.length)
		for (let i = 0; i < at.length; i++) at[i] = read(i)
	}
	all.set(field, { ids: iv, col: cv, at })
	return at
}
/** Each row's parent after a change: read again for the rows that changed, and those whose parent did. */
function carried(was: Parents, ids: Version, col: Version, rows: readonly string[], values: readonly Value[], read: (i: number) => number): Int32Array | null {
	const n = ids.length
	const moved = changeSince(was.ids, ids)
	const written = changeSince(was.col, col)
	if (!moved || !written) return null
	const change = { gone: union(moved.gone, written.gone), came: union(moved.came, written.came) }
	if (was.at.length - change.gone.length !== n - change.came.length || change.came.length > Math.max(64, n / 16)) return null
	if (!moved.gone.length && !moved.came.length) {
		if (!inPlace(written)) return null
		const now = written.came.map(read)
		if (now.every((p, k) => p === was.at[written.came[k]])) return was.at
		const at = was.at.slice()
		now.forEach((p, k) => (at[written.came[k]] = p))
		return at
	}
	// A value `kind:id` names the row `id` until there's one called `kind:id` itself.
	if (moved.came.some((i) => rows[i].includes(':'))) return null
	const to = placesAfter(change, was.at.length, n)
	const at = new Int32Array(n)
	for (let i = 0; i < to.length; i++) {
		const now = to[i]
		if (now < 0) continue
		const p = was.at[i] < 0 ? -1 : to[was.at[i]]
		const v = values[now]
		// One that named nothing can name a row that came.
		at[now] = p >= 0 || v === null || v === undefined || v === '' ? p : read(now)
	}
	for (const i of change.came) at[i] = read(i)
	return at
}

/** A view's rows as a tree: every row there is to show under its parent, whichever are open. */
type Tree = {
	parents: Int32Array
	idx: Int32Array
	stage: Uint8Array | null
	/** The rows, each before those under it: their places, where in this list what's under each ends, and how deep each is. */
	order: Int32Array
	end: Int32Array
	deep: Int32Array
	/** Each top-level row's place in `order`, by its place in the source (-1 for the others). */
	start: Int32Array
	/** The parents shown though the filters leave them out, by place. */
	dim: Uint8Array | null
	/** Sub-items under each row that show, and all it has in the view. */
	shown: Int32Array
	total: Int32Array
}

function treeOf(parents: Int32Array, idx: Int32Array, stage: Uint8Array | null, raises: boolean): Tree {
	const n = parents.length
	const have = new Uint8Array(n)
	for (let k = 0; k < idx.length; k++) have[idx[k]] = 1
	let dim: Uint8Array | null = null
	let list: Int32Array | number[] = idx
	if (raises) {
		// The parents the filters left out, each just before its first sub-item that passed.
		let out: number[] | null = null
		for (let k = 0; k < idx.length; k++) {
			let p = parents[idx[k]]
			if (p >= 0 && !have[p] && (!stage || stage[p] & VIEW)) {
				const chain: number[] = []
				for (; p >= 0 && !have[p] && (!stage || stage[p] & VIEW); p = parents[p]) {
					have[p] = 1
					chain.push(p)
				}
				dim ??= new Uint8Array(n)
				out ??= Array.from(idx.subarray(0, k))
				for (let c = chain.length - 1; c >= 0; c--) {
					dim[chain[c]] = 1
					out.push(chain[c])
				}
			}
			out?.push(idx[k])
		}
		if (out) list = out
	}
	/** The parent a row sits under here: one that shows too. */
	const under = (i: number) => {
		const p = parents[i]
		return p >= 0 && p !== i && have[p] ? p : -1
	}
	const first = new Int32Array(n).fill(-1)
	const next = new Int32Array(n).fill(-1)
	const last = new Int32Array(n)
	for (let k = 0; k < list.length; k++) {
		const i = list[k]
		const p = under(i)
		if (p < 0) continue
		if (first[p] < 0) first[p] = i
		else next[last[p]] = i
		last[p] = i
	}
	const order = new Int32Array(list.length)
	const end = new Int32Array(list.length)
	const deep = new Int32Array(list.length)
	const start = new Int32Array(n).fill(-1)
	let m = 0
	/** Puts a top-level row in `order`, and what's under it: not another top-level row, which a loop of parents has. */
	const lay = (top: number, tops: Uint8Array | null) => {
		start[top] = m
		const above: number[] = []
		let i = top
		for (;;) {
			const at = m++
			order[at] = i
			deep[at] = above.length
			let kid = first[i]
			while (kid >= 0 && tops?.[kid]) kid = next[kid]
			if (kid >= 0) {
				above.push(at)
				i = kid
				continue
			}
			end[at] = m
			for (;;) {
				if (!above.length) return
				let after = next[i]
				while (after >= 0 && tops?.[after]) after = next[after]
				if (after >= 0) {
					i = after
					break
				}
				const up = above.pop()!
				end[up] = m
				i = order[up]
			}
		}
	}
	for (let k = 0; k < list.length; k++) if (under(list[k]) < 0) lay(list[k], null)
	let tops: Uint8Array | null = null
	if (m < list.length) {
		// A row that is its own ancestor is under no top-level row, so the first of its loop goes to the top too, and the rest under it.
		tops = new Uint8Array(n)
		const placed = new Uint8Array(n)
		for (let k = 0; k < m; k++) placed[order[k]] = 1
		const place = (from: number) => {
			const stack = [from]
			while (stack.length) {
				const i = stack.pop()!
				if (placed[i]) continue
				placed[i] = 1
				for (let kid = first[i]; kid >= 0; kid = next[kid]) if (!placed[kid]) stack.push(kid)
			}
		}
		for (let k = 0; k < list.length; k++) {
			const i = list[k]
			if (under(i) < 0) tops[i] = 1
			else if (!placed[i]) (tops[i] = 1), place(i)
		}
		m = 0
		for (let k = 0; k < list.length; k++) if (tops[list[k]]) lay(list[k], tops)
	}
	const shown = new Int32Array(n)
	const total = new Int32Array(n)
	for (let k = 0; k < list.length; k++) {
		const p = under(list[k])
		if (p >= 0 && !tops?.[list[k]]) shown[p]++
	}
	for (let i = 0; i < n; i++) {
		const p = parents[i]
		if (p >= 0 && p !== i && (!stage || stage[i] & VIEW)) total[p]++
	}
	for (let i = 0; i < n; i++) total[i] = have[i] ? Math.max(total[i], shown[i]) : 0
	return { parents, idx, stage, order, end, deep, start, dim, shown, total }
}

/** A number for each of the source's rows, and the record a result has of them. */
type Noted<T> = { of: Int32Array[]; record: Record<string, T> }
/** What a view's rows were nested into, with what the next ask can go on from. */
type Nest = {
	field: string
	raises: boolean
	tree: Tree
	ids: readonly string[]
	/** What the groups' rows were nested from (null: not grouped) and into, and every row they hold. */
	from: (readonly string[])[] | null
	lists: List[]
	/** Every row of the groups together, once asked for. */
	all: string[] | null
	depth: Noted<number>
	subitems: Noted<SubitemCount>
	dim: Noted<true>
}
/** Rows as drawn, and all there are to draw. */
type List = { rows: string[]; idx: Int32Array; count: number; all: string[] | null }
/** How many views' nesting a source keeps. */
const MOST = 3
const nests = new WeakMap<DataSource, Nest[]>()

const sameView = (a: Uint8Array | null, b: Uint8Array | null, n: number) => {
	if (a === b) return true
	for (let i = 0; i < n; i++) if (((a ? a[i] : VIEW) ^ (b ? b[i] : VIEW)) & VIEW) return false
	return true
}
const sameInts = (a: Int32Array, b: Int32Array) => {
	if (a === b) return true
	if (a.length !== b.length) return false
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
	return true
}

/** The record of `of`'s numbers, a row's whose first isn't 0: the one before when it says the same. */
function noted<T>(ids: readonly string[], of: Int32Array[], entry: (i: number) => T, was: { ids: readonly string[]; noted: Noted<T> } | null): Noted<T> {
	if (was && sameNumbers(was.ids, ids, was.noted.of, of)) return { of, record: was.noted.record }
	const record: Record<string, T> = {}
	for (let i = 0; i < ids.length; i++) if (of[0][i]) record[ids[i]] = entry(i)
	return { of, record }
}
/** Whether each row has the numbers it had. */
function sameNumbers(was: readonly string[], ids: readonly string[], before: Int32Array[], after: Int32Array[]): boolean {
	if (was === ids) return before.every((b, k) => sameInts(b, after[k]))
	const [a, b] = [steadyVersion(was), steadyVersion(ids)]
	const c = a && b && changeSince(a, b)
	if (!c) return false
	let same = true
	runs(c, was.length, ids.length, (from, to, n) => {
		for (let k = 0; same && k < before.length; k++) for (let j = 0; j < n; j++) if (before[k][from + j] !== after[k][to + j]) return void (same = false)
	})
	if (!same) return false
	// The rows that went had none, or came back elsewhere with the same.
	const left = new Map<string, number>()
	for (const i of c.gone) if (before[0][i]) left.set(was[i], i)
	for (const i of c.came) {
		if (!after[0][i]) continue
		const from = left.get(ids[i])
		if (from === undefined || !before.every((b, k) => b[from] === after[k][i])) return false
		left.delete(ids[i])
	}
	return !left.size
}

/** `r` with its rows (and each group's) nested or with sub-items left out, as nestResult gives it; null when that can't be told by the rows' places. */
export function nested(source: DataSource, field: string, r: QueryResult, asked: Asked): QueryResult | null {
	const ids = idsOf(source)
	if (!source.column || !steadyVersion(ids) || isGrown(ids) || !positionsOf(ids).once) return null
	const { open, idx, stage, keepEmpty } = asked
	const parents = parentsOf(source, field, ids)
	/** Each group's rows, by their places. */
	const from = r.groups?.map((g) => {
		const at = placesOfRows(g.rows, ids)
		return at === null ? Int32Array.from(ids, (_, i) => i) : at
	})
	if (!parents || from?.includes(undefined)) return null
	const emptied = (was: RowGroup, rows: string[]) => !rows.length && was.rows.length > 0 && !keepEmpty

	if (asked.display === 'hidden') {
		const top = (rows: string[], at: ArrayLike<number>) => {
			const out: string[] = []
			const places: number[] = []
			for (let k = 0; k < rows.length; k++) {
				const i = at[k]
				if (parents[i] < 0 || parents[i] === i) (out.push(rows[k]), places.push(i))
			}
			notePlaces(out, ids, Int32Array.from(places))
			return out
		}
		if (!r.groups) return { ...r, rows: top(r.rows, idx) }
		const groups = r.groups.flatMap((g, k) => {
			const rows = top(g.rows, from![k]!)
			return emptied(g, rows) ? [] : [{ ...g, rows }]
		})
		const rows = groups.flatMap((g) => g.rows)
		if (!asked.repeats) onceRows.add(rows)
		return { ...r, groups, rows }
	}

	const raises = asked.parents
	const kept = nests.get(source) ?? []
	const mine = kept.filter((x) => x.field === field && x.raises === raises)
	const was = mine.find((x) => x.tree.parents === parents && x.tree.idx === idx) ?? mine[0]
	const still = was && was.tree.parents === parents && sameInts(was.tree.idx, idx) && sameView(was.tree.stage, stage, ids.length)
	const tree = still ? was.tree : treeOf(parents, idx, stage, raises)
	const { order, end, deep, start, dim } = tree
	const lists: List[] = []
	/** Whether only what's open can differ from the time before. */
	const sameFrom = still && (r.groups ? was.from?.length === r.groups.length && r.groups.every((g, k) => was.from![k] === g.rows) : !was.from)
	/** Calls `each` with where the rows under each of these top-level rows (all, for null) start and end in `order`. */
	const runsOf = (tops: ArrayLike<number> | null, count: number, each: (from: number, to: number) => void) => {
		if (!tops) each(0, order.length)
		else for (let k = 0; k < count; k++) if (start[tops[k]] >= 0) each(start[tops[k]], end[start[tops[k]]])
	}
	const idsAt = (places: Int32Array) => {
		const rows = new Array<string>(places.length)
		for (let k = 0; k < places.length; k++) rows[k] = ids[places[k]]
		notePlaces(rows, ids, places)
		return rows
	}
	/** Those rows as they show now. */
	const drawn = (tops: ArrayLike<number> | null, count: number, before: List | null | undefined): List => {
		let held = 0
		runsOf(tops, count, (from, to) => void (held += to - from))
		const at = new Int32Array(held)
		let m = 0
		runsOf(tops, count, (k, to) => {
			while (k < to) {
				const i = (at[m++] = order[k])
				// Nothing under it, or open: the next one. Closed: past what's under it.
				k = end[k] === k + 1 || dim?.[i] || open(ids[i]) ? k + 1 : end[k]
			}
		})
		const places = m < held ? at.slice(0, m) : at
		const all = sameFrom ? before!.all : null
		if (before && sameInts(before.idx, places) && isAt(before.rows, ids, places)) {
			notePlaces(before.rows, ids, before.idx)
			return { ...before, count: held, all }
		}
		return { rows: idsAt(places), idx: places, count: held, all }
	}
	/** Every one of them but the greyed parents: kept, as what's open doesn't change it. */
	const everyRow = (list: List, tops: ArrayLike<number> | null, count: number): string[] => {
		const had = list.all && placesOfRows(list.all, ids)
		// Handed out before, so anyone's to sort or change: one that was is made again.
		if (had && isAt(list.all!, ids, had)) return list.all!
		const at: number[] = []
		runsOf(tops, count, (from, to) => {
			for (let k = from; k < to; k++) if (!dim?.[order[k]]) at.push(order[k])
		})
		return (list.all = idsAt(Int32Array.from(at)))
	}

	let out: QueryResult
	let all: string[] | null = sameFrom ? was.all : null
	if (!r.groups) {
		const list = drawn(null, 0, was?.from ? null : was?.lists[0])
		lists.push(list)
		out = { ...r, rows: list.rows, ...(list.rows.length < order.length || dim ? { all: everyRow(list, null, 0) } : {}) }
	} else {
		const groups = r.groups.flatMap((g, k): RowGroup[] => {
			const tops = from![k]!
			const list = drawn(tops, g.rows.length, was?.from ? was.lists[k] : null)
			lists.push(list)
			if (emptied(g, list.rows)) return []
			const every = list.rows.length < list.count ? everyRow(list, tops, g.rows.length) : null
			return [{ ...g, rows: list.rows, ...(every ? { all: every, total: every.length } : {}) }]
		})
		const rows = groups.flatMap((g) => g.rows)
		if (!asked.repeats) onceRows.add(rows)
		const shut = groups.some((g) => g.all)
		if (shut) {
			const every = groups.flatMap((g) => g.all ?? g.rows)
			if (!all || !sameList(all, every)) all = every
			if (!asked.repeats) onceRows.add(all)
		}
		out = { ...r, groups, rows, ...(shut ? { all: all! } : {}) }
	}

	const before = was ? { ids: was.ids } : null
	let depths = was?.depth.of[0]
	if (!sameFrom) {
		depths = new Int32Array(ids.length)
		if (!r.groups) for (let k = 0; k < order.length; k++) depths[order[k]] = deep[k]
		else
			r.groups.forEach((g, n) => {
				for (let k = 0; k < g.rows.length; k++) {
					const at = start[from![n]![k]]
					if (at >= 0) for (let j = at; j < end[at]; j++) depths![order[j]] = deep[j]
				}
			})
	}
	const nest: Nest = {
		field,
		raises,
		tree,
		ids,
		from: r.groups?.map((g) => g.rows) ?? null,
		lists,
		all,
		depth: sameFrom ? was.depth : noted(ids, [depths!], (i) => depths![i], before && { ...before, noted: was.depth }),
		subitems: still ? was.subitems : noted(ids, [tree.total, tree.shown], (i) => ({ shown: tree.shown[i], total: tree.total[i] }), before && { ...before, noted: was.subitems }),
		dim: still ? was.dim : noted(ids, [dim ? Int32Array.from(dim) : new Int32Array(ids.length)], () => true as const, before && { ...before, noted: was.dim }),
	}
	// What was nested from other parents is of no more use to any view.
	nests.set(source, [nest, ...kept.filter((x) => (still ? x !== was : true) && x.tree.parents === parents)].slice(0, MOST))
	return { ...out, depth: nest.depth.record, subitems: nest.subitems.record, dim: nest.dim.record }
}
