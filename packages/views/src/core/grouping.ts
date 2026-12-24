/**
 * A view's rows put in groups by a property's values, before the view's own rule (its order, folded
 * and empty groups) is applied. The last grouping is kept with its source: rows that came in parts
 * are added to its groups, and after an edit only the groups it touched are made again, so the
 * others hand back the lists of rows they had.
 */
import type { Hue } from '@parasolui/tokens/hues'
import type { DataSource, Field } from './model'
import { NO_GROUP, typeOf, type GroupKey } from './types'
import { clockKey } from './clock'
import { dictGrewFrom, grown, grownFrom, isGrown, settingsKey, type Dict } from './columns'
import { carryList, changeSince, inPlace, placesAfter, steadyVersion } from './changes'
import { GroupNotes } from './group-places'
import { isAt } from './places'

export type Grouping = {
	ids: readonly string[]
	idx: Int32Array
	d: Dict
	gf: Field
	/** The property itself, where `gf` is a plain copy of it (./settings plainField). */
	of: Field
	t: unknown
	/** The field's settings, which its groups' names come from; null when they can change with nothing here changing. */
	settings: string | null
	/** For dates: the day and time zone they were put in groups under ("Today" is another day tomorrow). */
	clock: string
	/** Each row's groups and places in them, by its place in `ids` (core/group-places). */
	notes: GroupNotes
	/** The groups a value falls in, by its slot in `d`: worked out once per distinct value. */
	keysOf: (GroupKey[] | undefined)[]
	/** The groups by key, in the order they first show in the rows. */
	groups: Map<string, Grouped>
	/** Whether a row can be in two groups. */
	repeats: boolean
}
export type Grouped = { key: string; label: string; hue: Hue | undefined; rows: string[]; g: number }

/** How many groupings a property keeps: a few views of the same rows each have their own. */
const KEPT = 4
/** The last groupings per source and property, the latest first. */
const groupings = new WeakMap<DataSource, Map<string, Grouping[]>>()

/** Whether `after` is `before` or grew from it (a column that came in parts). */
export function grewTo(before: Dict, after: Dict): boolean {
	for (let d: Dict | undefined = after, steps = 0; d && steps < 8; d = dictGrewFrom(d), steps++) if (d === before) return true
	return false
}
/** Whether `a` starts with `b`'s items. */
export function startsWith(a: Int32Array, b: Int32Array): boolean {
	if (b.length > a.length) return false
	for (let k = 0; k < b.length; k++) if (a[k] !== b[k]) return false
	return true
}
/** Whether `after` is `before` or grew from it (`grown`). */
function idsGrewTo(before: readonly string[], after: readonly string[]): boolean {
	for (let a: readonly string[] | undefined = after, steps = 0; a && steps < 8; a = grownFrom(a), steps++) if (a === before) return true
	return false
}

type Asked = { ids: readonly string[]; idx: Int32Array; d: Dict; gf: Field; of: Field; t: ReturnType<typeof typeOf>; settings: string | null; clock: string }

/** The rows of `idx` in their groups, in `idx`'s order. */
export function groupRows(source: DataSource, idx: Int32Array, ids: readonly string[], d: Dict, gf: Field, t: ReturnType<typeof typeOf>, of = gf): Grouping {
	let byField = groupings.get(source)
	if (!byField) groupings.set(source, (byField = new Map()))
	const last = byField.get(gf.id) ?? []
	const asked = { ids, idx, d, gf, of, t, settings: settingsKey(gf), clock: gf.type === 'date' ? clockKey() : '' }
	if (!steadyVersion(ids) || !d.version || isGrown(ids)) {
		const made = inParts(last[0], asked)
		byField.set(gf.id, [made])
		return made
	}
	// An option renamed in place, and no row changed: the groups are as they were, names and all, until one does.
	const as = last.find((g) => g.settings !== asked.settings && g.of === of && g.t === t && g.d === d && g.ids === ids && g.idx.length === idx.length && startsWith(idx, g.idx))
	if (as) return as
	for (const [k, prev] of last.entries()) {
		const made = regrouped(prev, asked)
		if (!made) continue
		// The one it was made from goes: this one answers for it.
		if (k || made !== prev) byField.set(gf.id, [made, ...last.filter((g) => g !== prev)])
		return made
	}
	const made = sorted(last[0], asked)
	// Only the latest of any other rows, or another source's column, is of use.
	byField.set(gf.id, [made, ...last.filter((g) => holds(g, asked) && g.ids === ids)].slice(0, KEPT))
	return made
}

/** The groups a value falls in, by its slot: the one for rows without a value when none. */
function keysIn({ gf, t, d }: Asked, keysOf: Grouping['keysOf']): (s: number) => GroupKey[] {
	const none = [{ key: NO_GROUP, label: `No ${gf.name}` }]
	return (s) => {
		const keys = (keysOf[s] ??= t.groups(d.distinct[s], gf))
		return keys.length ? keys : none
	}
}
/** Whether what a grouping worked out per value still holds: the same values in the same slots, read by the same settings on the same day. */
const holds = (prev: Grouping, a: Asked) => prev.d.vocab === a.d.vocab && prev.t === a.t && a.settings !== null && prev.settings === a.settings && prev.clock === a.clock

/**
 * Every row's group, counted and then filled in: two passes over numbers, and a list of ids only for
 * a group that isn't as it was.
 */
function sorted(prev: Grouping | undefined, a: Asked): Grouping {
	const { ids, idx, d } = a
	const n = idx.length
	const keysOf: Grouping['keysOf'] = prev && holds(prev, a) ? prev.keysOf : new Array(d.distinct.length)
	const keys = keysIn(a, keysOf)
	const byKey = new Map<string, number>()
	const first: GroupKey[] = []
	const counts: number[] = []
	/** Each value's group: -1 not asked yet, -2 several (`many`). */
	const one = new Int32Array(d.distinct.length).fill(-1)
	const many = new Map<number, number[]>()
	const at = (k: GroupKey) => {
		let g = byKey.get(k.key)
		if (g === undefined) byKey.set(k.key, (g = first.push(k) - 1)), counts.push(0)
		return g
	}
	for (let k = 0; k < n; k++) {
		const s = d.slot[idx[k]]
		let g = one[s]
		if (g === -1) {
			const gs = keys(s).map(at)
			one[s] = g = gs.length === 1 ? gs[0] : -2
			if (g === -2) many.set(s, gs)
		}
		if (g >= 0) counts[g]++
		else for (const x of many.get(s)!) counts[x]++
	}
	const places = counts.map((c) => new Int32Array(c))
	const next = new Int32Array(counts.length)
	for (let k = 0; k < n; k++) {
		const i = idx[k]
		const g = one[d.slot[i]]
		if (g >= 0) places[g][next[g]++] = i
		else for (const x of many.get(d.slot[i])!) places[x][next[x]++] = i
	}
	const notes = new GroupNotes(ids)
	const groups: Grouping['groups'] = new Map()
	first.forEach((k, g) => {
		const was = prev?.groups.get(k.key)?.rows
		const rows = was && isAt(was, ids, places[g]) ? was : idsAt(ids, places[g])
		groups.set(k.key, { key: k.key, label: k.label, hue: k.hue, rows, g: notes.hold(rows, places[g]) })
	})
	return { ...a, notes, keysOf, groups, repeats: many.size > 0 }
}
function idsAt(ids: readonly string[], places: Int32Array): string[] {
	const out = new Array<string>(places.length)
	for (let k = 0; k < places.length; k++) out[k] = ids[places[k]]
	return out
}

/** Past this many rows changed, they are all put in groups again. */
const FEW = 64

/**
 * The last grouping with what changed since worked in: a row that went, came, moved or got another
 * value leaves its groups and goes into those it's in now, and every other group keeps its list.
 * Null when that can't be told, or too much changed.
 */
function regrouped(prev: Grouping, a: Asked): Grouping | null {
	const { ids, idx, d } = a
	// Its groups' lists are anyone's to sort or change: then they are all made again.
	for (const g of prev.groups.values()) if (!isAt(g.rows, prev.ids, prev.notes.places[g.g])) return null
	// The names can have changed (a ref's): all are read again, unless nothing at all did.
	if (prev.ids === ids && prev.idx === idx && prev.d === d && prev.gf === a.gf && prev.t === a.t && prev.settings === a.settings) return prev
	if (!holds(prev, a) || !prev.d.version || !d.version) return null
	const [ids0, ids1, idx0, idx1] = [steadyVersion(prev.ids), steadyVersion(ids), steadyVersion(prev.idx), steadyVersion(idx)]
	const rows = ids0 && ids1 && changeSince(ids0, ids1)
	const order = prev.idx === idx ? { gone: [], came: [] } : idx0 && idx1 && changeSince(idx0, idx1)
	const values = changeSince(prev.d.version, d.version)
	if (!rows || !order || !values || order.gone.length + order.came.length + values.gone.length > FEW) return null
	const keys = keysIn(a, prev.keysOf)
	/** The places each touched group loses, by key, and the rows each gets: where in `idx`, and which. */
	const out = new Map<string, Set<number>>()
	const into = new Map<string, number[]>()
	const old = new Set([...order.gone.map((p) => prev.idx[p]), ...values.gone])
	for (const i of old) for (const k of keys(prev.d.slot[i])) out.set(k.key, (out.get(k.key) ?? new Set()).add(i))
	const now = new Set(order.came)
	const added = new Set(order.came.map((p) => idx[p]))
	for (const i of values.came) if (!added.has(i)) { const p = idx.indexOf(i); if (p >= 0) now.add(p) }
	let repeats = prev.repeats
	// The last in the rows first, so the row each goes before is in its group already.
	for (const p of [...now].sort((x, y) => y - x)) {
		const ks = keys(d.slot[idx[p]])
		if (ks.length > 1) repeats = true
		for (const k of ks) into.set(k.key, [...(into.get(k.key) ?? []), p])
	}

	const to = inPlace(rows) ? null : placesAfter(rows, prev.ids.length, ids.length)
	const notes = new GroupNotes(ids)
	const groups: Grouping['groups'] = new Map()
	// Whether the groups may first show in another order: one is new or gone, or starts with another row.
	let reorder = false
	const make = (key: string, was: Grouped | undefined) => {
		const before = was ? prev.notes.places[was.g] : []
		const n = was?.rows.length ?? 0
		const lost = out.get(key)
		const got = into.get(key)
		if (was && !lost && !got) {
			const places = to ? Int32Array.from({ length: n }, (_, k) => to[before[k]]) : before
			groups.set(key, { ...was, g: notes.hold(was.rows, places) })
			return
		}
		const gone: number[] = []
		if (lost) for (let k = 0; k < n; k++) if (lost.has(before[k])) gone.push(k)
		let places: number[] = []
		let g = 0
		for (let k = 0; k < n; k++) {
			if (gone[g] === k) g++
			else places.push(to ? to[before[k]] : before[k])
		}
		const came: number[] = []
		if (got) {
			const isIn = new Int8Array(d.distinct.length)
			for (const p of got) {
				// Before the next row of the group in the view's order.
				let q = p + 1
				for (; q < idx.length; q++) {
					const s = d.slot[idx[q]]
					if (!isIn[s]) isIn[s] = keys(s).some((k) => k.key === key) ? 1 : -1
					if (isIn[s] > 0) break
				}
				const at = q < idx.length ? places.indexOf(idx[q]) : places.length
				places.splice(at, 0, idx[p])
				// After the one just put in, for a row whose value says this group twice.
				for (let c = 0; c < came.length; c++) if (came[c] >= at) came[c]++
				came.push(at)
			}
			came.sort((x, y) => x - y)
		}
		const c = { gone, came }
		if (!places.length) {
			reorder = true
			return
		}
		const same = was && inPlace(c) && came.every((k) => was.rows[k] === ids[places[k]])
		const list = same ? was.rows : was ? carryList(was.rows, c, places.length, (k) => ids[places[k]]) : places.map((i) => ids[i])
		if (!was || gone[0] === 0 || came[0] === 0) reorder = true
		const name = keys(d.slot[places[0]]).find((k) => k.key === key)!
		groups.set(key, { key, label: name.label, hue: name.hue, rows: list, g: notes.hold(list, Int32Array.from(places)) })
	}
	for (const [key, was] of prev.groups) make(key, was)
	for (const key of into.keys()) if (!prev.groups.has(key)) make(key, undefined)
	return { ...a, notes, keysOf: prev.keysOf, groups: reorder ? asTheyShow(groups, idx, d, keys) : groups, repeats }
}
/** The groups in the order they first show in the rows. */
function asTheyShow(groups: Grouping['groups'], idx: Int32Array, d: Dict, keys: (s: number) => GroupKey[]): Grouping['groups'] {
	const out: Grouping['groups'] = new Map()
	const seen = new Uint8Array(d.distinct.length)
	for (let k = 0; k < idx.length && out.size < groups.size; k++) {
		const s = d.slot[idx[k]]
		if (seen[s]) continue
		seen[s] = 1
		for (const { key } of keys(s)) if (!out.has(key)) out.set(key, groups.get(key)!)
	}
	return out
}

/**
 * For a source filling in parts, or one that doesn't say how its rows change. When the rows are the
 * last grouping's with more after them (a part in, the same values in the same slots), the new rows
 * go into its groups: a group that gets rows is a new array (the one before stays as it was), and the
 * notes grow. A part then costs its own rows and a copy of the groups it adds to, not every row's
 * group worked out again.
 */
function inParts(prev: Grouping | undefined, asked: Asked): Grouping {
	const { ids, idx, d, gf, of, t } = asked
	const adds = !!prev && prev.of === of && prev.t === t && grewTo(prev.d, d) && idsGrewTo(prev.ids, ids) && startsWith(idx, prev.idx)
	if (adds && idx.length === prev!.idx.length) return prev!
	const notes = adds ? prev!.notes : new GroupNotes(ids)
	if (adds) notes.grow(ids)
	const groups: Grouping['groups'] = adds ? new Map(prev!.groups) : new Map()
	const copied = new Set<string>()
	const keysOf = adds ? prev!.keysOf : new Array(d.distinct.length)
	const none = `No ${gf.name}`
	let repeats = adds && prev!.repeats
	// A group this call adds rows to: copied once, the first time, so the grouping before keeps its own.
	const open = (key: string, label: string, hue: Hue | undefined): Grouped => {
		let g = groups.get(key)
		if (!g || !copied.has(key)) {
			g = g ? { ...g, rows: g.rows.slice() } : { key, label, hue, rows: [], g: notes.group() }
			groups.set(key, g)
			notes.name(g.rows, g.g)
			copied.add(key)
		}
		return g
	}
	// Each value's groups, found once a call rather than once for each of its rows.
	const into: (Grouped[] | undefined)[] = new Array(d.distinct.length)
	for (let k = adds ? prev!.idx.length : 0; k < idx.length; k++) {
		const i = idx[k]
		const s = d.slot[i]
		let gs = into[s]
		if (!gs) {
			const keys = (keysOf[s] ??= t.groups(d.distinct[s], gf)) as GroupKey[]
			if (keys.length > 1) repeats = true
			gs = into[s] = keys.length ? keys.map((key) => open(key.key, key.label, key.hue)) : [open(NO_GROUP, none, undefined)]
		}
		const row = ids[i]
		for (let j = 0; j < gs.length; j++) {
			const g = gs[j]
			notes.add(g.g, i)
			g.rows.push(row)
		}
	}
	// A group that got rows is its rows before with them added (what's kept for those carries over).
	if (adds) for (const key of copied) {
		const was = prev!.groups.get(key)
		if (was) grown(was.rows, groups.get(key)!.rows)
	}
	return { ...asked, notes, keysOf, groups, repeats }
}
