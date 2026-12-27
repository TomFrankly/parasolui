/**
 * What a view shows: the source's rows, less the hidden ones and those the filters and the search
 * leave out, sorted, then put in groups. Pure: the same source and view give the same result, so a
 * component just derives it.
 */
import type { Hue } from '@parasolui/tokens/hues'
import type { DataSource, Field, Value } from './model'
import { filterRules, groupField, scopeFixes, scopeRules, thisPageRules, viewForPage, withThisPage, type FilterItem, type FilterRule, type GroupOrder, type GroupRule, type SortRule, type ViewConfig, type ViewKind } from './view'
import { formatValue, isEmpty, NO_GROUP, typeOf } from './types'
import { summariesFor, summarize, summaryValue } from './summary'
import { nested } from './nest'
import { nestResult, parentId, subitemDisplay, type Nesting, type SubitemCount } from './subitems'
import { couldHold } from './could-hold'
import { plainField } from './settings.svelte'
import { digitsOfItsOwn, sortsAsText } from './as-text'
import { ROUGH_FROM, roughly } from './rough-order'
import { clockKey } from './clock'
import { columnHeld, columnOf, dictOf, goneBy, grown, grownFrom, idsOf, isGrown, lowerTextOf, placesKnown, plainDictOf, positionsOf, READ, SEARCHED, settingsKey, SORTED, standing, startRun, takeUp, TESTED, type Dict } from './columns'
import { steadyVersion, type Version } from './changes'
import { HIDDEN, keep, kept, OWN, SCOPE, SHOWN, VIEW, wider, type Counts, type Kept } from './kept'
import { narrow, picks, rulesOf, type DictOf, type Rules } from './rules'
import { onceRows } from './once-rows'
import { onceIn, rowsOf } from './group-places'
import { grewTo, groupRows, startsWith } from './grouping'
import { isAt, notePlaces, placeOf } from './places'

export { placeOf }

export type RowGroup = {
	key: string
	label: string
	hue?: Hue
	rows: string[]
	collapsed: boolean
	/** The value the groups are ordered by, as the header shows it ("12", "3 h"), when they're ordered by a count or a summary. */
	measure?: string
	/**
	 * Every row the group holds, when `rows` leaves some undrawn: those behind Load more
	 * (ViewConfig.loadLimit) and a closed parent's sub-items (ViewConfig.subitems). Unset: `rows` is
	 * all of them. Counts and summaries read it (allRows).
	 */
	all?: string[]
	/** How many rows the group holds (`all`'s length), set with `all`: what its heading counts (rowCount). */
	total?: number
	/** Top-level rows waiting behind this group's Load more (ViewConfig.loadLimit); unset when none wait. */
	more?: number
}

/**
 * A board's sub-group (ViewConfig.subgroup, Notion's "Sub-group"): one row of the board. `rows` are
 * its cards, each once; `groups` holds them column by column, one entry per group of the result, in
 * the same order (key, label, hue and `collapsed` are the column's; `rows`, `all`, `total` and
 * `more` are this sub-group's part of it).
 */
export type Subgroup = RowGroup & { groups: RowGroup[] }

export type QueryResult = {
	/** The rows that show, in order (all groups' rows, collapsed ones too). */
	rows: string[]
	/** The groups, when the view groups; null otherwise. */
	groups: RowGroup[] | null
	/** Groups hidden one by one (GroupRule.hidden), with their rows, in the order they'd show; unset when none are. */
	hiddenGroups?: RowGroup[]
	/**
	 * A board's sub-groups, when the view has them (ViewConfig.subgroup): each with its own part of
	 * every column. Only a board gets them; a table, list or gallery is as without the setting. With
	 * a load limit, each sub-group's column is cut on its own, and has its own Load more.
	 */
	subgroups?: Subgroup[]
	/** Rows left out by filters and search (not those outside the view's scope: they were never the reader's to see). */
	filteredOut: number
	/** Rows the view's scope lets in, before hidden rows, the reader's filter and search. Only when the view has a scope that applies (ViewConfig.scope). */
	inScope?: number
	/** Rows hidden by hand (shown anyway when the view shows hidden rows). */
	hidden: number
	/**
	 * Every row the view holds, when `rows` leaves some undrawn: those behind Load more
	 * (ViewConfig.loadLimit) and a closed parent's sub-items (ViewConfig.subitems); a greyed parent
	 * (`dim`) isn't one of them. Unset: `rows` is all of them. Summaries and an export read it (allRows).
	 */
	all?: string[]
	/** Top-level rows waiting behind Load more, in every group together (ViewConfig.loadLimit); unset when none wait. */
	more?: number
	/** How deep each row sits under a parent row, when the view nests sub-items (ViewConfig.subitems); missing = 0. */
	depth?: Record<string, number>
	/** Each parent row's sub-items, when the view nests them: how many show under it and how many it has; missing = none. */
	subitems?: Record<string, SubitemCount>
	/** Rows the filters leave out, shown only as the parent of a row that passes (Notion greys them). */
	dim?: Record<string, true>
}

/** What the view model knows that the view's config doesn't: which parents are open, how many more rows were loaded. */
export type QueryOptions = {
	/** Parents whose sub-items show (ViewConfig.subitems, nested). Left out: none. */
	open?: (row: string) => boolean
	/**
	 * Rows loaded past the load limit so far (ViewConfig.loadLimit), in a group (by its key) or, for a
	 * view without groups, in the view (null); on a board with sub-groups, in that group's part of a
	 * sub-group (`subgroup`, its key). Left out: none.
	 */
	loaded?: (group: string | null, subgroup?: string) => number
}

/** Every row a result or one of its groups holds: `rows`, with those it doesn't draw (behind Load more, under a closed parent). */
export const allRows = (x: { rows: string[]; all?: string[] }) => x.all ?? x.rows
/** How many rows a group holds, drawn or not: what its heading counts. */
export const rowCount = (g: { rows: string[]; total?: number }) => g.total ?? g.rows.length

/** The layouts a load limit cuts: a calendar places rows on their dates and a graph by its arrows, and a gallery has no Load more yet, so those show every row. */
export const limitsRows = (kind: ViewKind) => kind === 'table' || kind === 'list' || kind === 'board'

export { NO_GROUP }

export function runQuery(source: DataSource, view: ViewConfig, opts: QueryOptions = {}): QueryResult {
	startRun()
	const a = arrange(source, view)
	let r = a.result
	// The view's sub-items and load limit (unset: nothing changes).
	const sub = view.subitems
	if (sub && source.fields.some((f) => f.id === sub.field)) {
		const display = subitemDisplay(sub, view.kind)
		if (display !== 'flattened') {
			const parentsShow = !r.groups && (view.kind === 'table' || view.kind === 'list')
			const open = opts.open ?? (() => false)
			r = nested(source, sub.field, r, { display, open, idx: a.idx, stage: a.stage, parents: parentsShow, keepEmpty: a.keepsEmpty, repeats: a.repeats }) ?? nestById(source, sub.field, r, { display, open, matched: a.matched, inView: idsOf(source).filter((_, i) => !a.stage || a.stage[i] & VIEW), parents: parentsShow, keepEmpty: a.keepsEmpty })
		}
	}
	// A board's sub-groups split each column's cards (unset, or another layout: nothing changes).
	if (a.subgroups) r = splitSubgroups(r, a.subgroups.groups, a.subgroups.keepsEmpty, a.subgroups.split, a.subgroups.split.repeats)
	if (view.loadLimit && limitsRows(view.kind)) r = limitRows(r, view.loadLimit, opts.loaded)
	return r
}

/** Sub-items nested row by row, by their ids: over any source. */
function nestById(source: DataSource, field: string, r: QueryResult, n: Omit<Nesting, 'parentOf'>): QueryResult {
	const at = positionsOf(idsOf(source))
	const isRow = (id: string) => at.has(id)
	const col = columnOf(source, field)
	const parents = new Map<string, string | null>()
	const parentOf = (row: string) => {
		let p = parents.get(row)
		if (p === undefined) {
			const i = at.get(row)
			parents.set(row, (p = parentId(i === undefined ? source.cell(row, field).value : col[i], isRow)))
		}
		return p
	}
	return nestResult(r, { ...n, parentOf })
}

const unique = (rows: string[]) => [...new Set(rows)]

/**
 * Compares two rows by sort rules (a view's Sort): later rules break ties in earlier ones, an empty
 * value stays last whichever way a rule goes, and rows still tied keep the source's order.
 */
export function rowComparator(source: DataSource, rules: SortRule[]): (a: string, b: string) => number {
	const sorts = sortsOf(source, rules)
	// Ranked on first use, over every row of the source (one read of each value, as a sort needs).
	let ranked: { at: Map<string, number>; keys: SortKey[] } | null = null
	return (a, b) => {
		if (!ranked) {
			const rows = idsOf(source)
			ranked = { at: new Map(rows.map((r, i) => [r, i])), keys: sortKeys(source, rows, sorts) }
		}
		const i = ranked.at.get(a)
		const j = ranked.at.get(b)
		// A row the source doesn't have (yet) has nothing to rank by: it sorts as an empty value would.
		if (i === undefined || j === undefined) return i === j ? 0 : i === undefined ? 1 : -1
		return compareRanked(ranked.keys, i, j)
	}
}

/** The view's sort rules on fields the source has, with their direction as a sign. */
function sortsOf(source: DataSource, rules: SortRule[]): { f: Field; dir: number }[] {
	const byId = new Map(source.fields.map((f) => [f.id, f]))
	return rules.flatMap((s) => (byId.has(s.field) ? [{ f: byId.get(s.field)!, dir: s.dir === 'asc' ? 1 : -1 }] : []))
}

/**
 * One sort rule's values, worked out once per sort rather than once per comparison: each row's
 * value's rank among the distinct values (`rank`, equal values share one) and whether it's empty.
 */
type SortKey = { rank: Int32Array; empty: Uint8Array; dir: number }

/**
 * Ranks `rows` by each sort rule (decorate, sort, undecorate). Each value is read once, and the
 * type's `compare` runs only between distinct values: a multi-choice or a date column has a few
 * hundred of those however many rows there are, so a sort of 10,000 rows compares integers.
 */
function sortKeys(source: DataSource, rows: readonly string[], sorts: { f: Field; dir: number }[]): SortKey[] {
	const n = rows.length
	return sorts.map(({ f, dir }) => {
		const t = typeOf(f, source.kinds)
		const prim = new Map<unknown, number>()
		const obj = new Map<string, number>()
		const distinct: Value[] = []
		const slot = new Int32Array(n)
		for (let i = 0; i < n; i++) {
			const v = source.cell(rows[i], f.id).value
			let s: number | undefined
			if (v !== null && typeof v === 'object') {
				// Values are JSON: equal text is an equal value. A list of ids (a multi-choice) is the common one.
				const k = Array.isArray(v) && v.every((x) => typeof x === 'string') ? `a${v.join('\u0000')}` : `j${JSON.stringify(v)}`
				s = obj.get(k)
				if (s === undefined) obj.set(k, (s = distinct.push(v) - 1))
			} else {
				s = prim.get(v)
				if (s === undefined) prim.set(v, (s = distinct.push(v) - 1))
			}
			slot[i] = s
		}
		const blank = distinct.map(isEmpty)
		// Empty values go last whichever way, as rowComparator always had them; the rest by the type.
		const cmp = (a: number, b: number) => (blank[a] !== blank[b] ? (blank[a] ? 1 : -1) : t.compare(distinct[a], distinct[b], f))
		const order = distinct.map((_, i) => i).sort(cmp)
		const byValue = new Int32Array(distinct.length)
		let r = 0
		for (let j = 0; j < order.length; j++) {
			if (j && cmp(order[j - 1], order[j]) !== 0) r++
			byValue[order[j]] = r
		}
		const rank = new Int32Array(n)
		const empty = new Uint8Array(n)
		for (let i = 0; i < n; i++) {
			rank[i] = byValue[slot[i]]
			empty[i] = blank[slot[i]] ? 1 : 0
		}
		return { rank, empty, dir }
	})
}

/** Compares the rows at `i` and `j` by their ranks: later rules break ties, then their order. */
function compareRanked(keys: SortKey[], i: number, j: number): number {
	for (const k of keys) {
		if (k.empty[i] !== k.empty[j]) return k.empty[i] ? 1 : -1
		const c = k.rank[i] - k.rank[j]
		if (c) return c * k.dir
	}
	return i - j
}

/** `rows` (in the source's order) sorted by `rules`, as rowComparator compares them; rows still tied keep their order. */
export function sortRows(source: DataSource, rows: string[], rules: SortRule[]): string[] {
	const sorts = sortsOf(source, rules)
	if (!sorts.length || rows.length < 2) return rows.slice()
	const keys = sortKeys(source, rows, sorts)
	const idx = Array.from({ length: rows.length }, (_, i) => i).sort((i, j) => compareRanked(keys, i, j))
	return idx.map((i) => rows[i])
}

/** Where a split into sub-groups is kept (a source, by the two properties), and whether the columns' groups repeat a row. */
type SplitAt = { source: DataSource; key: string; repeats: boolean }
/** One sub-group's part of one column, as last split: the column's rows and the sub-group's it was split from. */
type Cell = { from: readonly string[]; sub: readonly string[]; rows: string[] }
/** The last split per source and pair of properties: as rows come in parts, each part's rows are split, not every row again. */
const splits = new WeakMap<DataSource, Map<string, { cells: Map<string, Cell>; subs: Map<string, { cells: string[][]; rows: string[]; all?: string[] }> }>>()
/** Whether `after` is `before`, or was made from it by adding rows to its end (`grown`), a few steps back at most. */
function sameOrGrown(before: readonly string[], after: readonly string[]): boolean {
	for (let a: readonly string[] | undefined = after, steps = 0; a && steps < 8; a = grownFrom(a), steps++) if (a === before) return true
	return false
}

/**
 * A grouped result with each group's rows split among the sub-groups (`subs`: the matched rows
 * grouped by the sub-group's property). A sub-item drawn under its parent stays with it, in the
 * parent's sub-group, as it stays in the parent's group. The groups themselves are left as they are.
 *
 * As rows come in parts, a column and a sub-group each only gain rows at their end (`grown`): the
 * column's new rows are split by the sub-group's new ones, and the rest is the split before, so a
 * part costs its rows, not the whole result's again.
 */
function splitSubgroups(r: QueryResult, subs: RowGroup[], keepsEmpty: boolean, at?: SplitAt, repeats = true): QueryResult {
	if (!r.groups) return r
	const depth = r.depth
	let bySource = at && splits.get(at.source)
	if (at && !bySource) splits.set(at.source, (bySource = new Map()))
	// Sub-items drawn under their parents move with them: split afresh.
	const keeps = !!bySource && !depth && !r.groups.some((g) => g.all)
	const prev = keeps ? bySource!.get(at!.key) : undefined
	const cells = new Map<string, Cell>()
	const subRows = new Map<string, { cells: string[][]; rows: string[]; all?: string[] }>()
	const subgroups = subs.flatMap((sub): Subgroup[] => {
		let has: Set<string> | null = null
		// The sub-group's rows added since the split before (by the rows it was split from then).
		let gainedSince: readonly string[] | null = null
		let gained: Set<string> | null = null
		const pick = (rows: string[]) => {
			if (!rows.length) return []
			has ??= new Set(sub.rows)
			const out: string[] = []
			let on = false
			for (const row of rows) {
				if (!depth?.[row]) on = has.has(row)
				if (on) out.push(row)
			}
			return out
		}
		const groups = r.groups!.map((g): RowGroup => {
			const id = `${sub.key}\u0000${g.key}`
			const was = prev?.cells.get(id)
			let rows: string[]
			if (was && was.from === g.rows && was.sub === sub.rows) rows = was.rows
			else if (was && sameOrGrown(was.from, g.rows) && sameOrGrown(was.sub, sub.rows)) {
				// The column's new rows are new to the view: in this sub-group if it gained them.
				if (gainedSince !== was.sub) (gainedSince = was.sub), (gained = new Set(sub.rows.slice(was.sub.length)))
				rows = was.rows
				if (gained!.size) {
					const added: string[] = []
					for (let i = was.from.length; i < g.rows.length; i++) if (gained!.has(g.rows[i])) added.push(g.rows[i])
					if (added.length) rows = grown(was.rows, was.rows.concat(added)) as string[]
				}
			} else rows = pick(g.rows)
			if (keeps) cells.set(id, { from: g.rows, sub: sub.rows, rows })
			const all = g.all ? pick(g.all) : rows
			return { key: g.key, label: g.label, hue: g.hue, collapsed: g.collapsed, rows, ...(g.all ? { all, total: all.length } : {}) }
		})
		// The sub-group's rows, column by column, each once: as before when no column changed.
		const before = prev?.subs.get(sub.key)
		const same = !!before && before.cells.length === groups.length && groups.every((g, k) => g.rows === before.cells[k])
		const rows = same ? before!.rows : repeats ? unique(groups.flatMap((g) => g.rows)) : groups.flatMap((g) => g.rows)
		const all = same ? (before!.all ?? before!.rows) : groups.some((g) => g.all) ? unique(groups.flatMap(allRows)) : rows
		if (keeps) subRows.set(sub.key, { cells: groups.map((g) => g.rows), rows, ...(all !== rows ? { all } : {}) })
		// One whose rows all sit under parents in other sub-groups goes, as a group emptied that way does.
		if (!all.length && sub.rows.length && !keepsEmpty) return []
		return [{ ...sub, rows, ...(all.length !== rows.length ? { all, total: all.length } : {}), groups }]
	})
	if (bySource) {
		if (keeps) bySource.set(at!.key, { cells, subs: subRows })
		else bySource.delete(at!.key)
	}
	return { ...r, subgroups }
}

/**
 * A load limit (Notion's): the first `limit` top-level rows of the view, or of each group, and those
 * Load more has added (`loaded`). A parent keeps the sub-items drawn under it, which don't count.
 * `more` says how many wait; `all` and `total` keep every row, for counts and summaries.
 */
export function limitRows(r: QueryResult, limit: number, loaded?: (group: string | null, subgroup?: string) => number): QueryResult {
	const size = Math.floor(limit)
	if (!(size > 0)) return r
	const depth = r.depth
	const cut = (rows: string[], group: string | null, subgroup?: string): { rows: string[]; more: number } | null => {
		const cap = size + Math.max(0, (subgroup === undefined ? loaded?.(group) : loaded?.(group, subgroup)) ?? 0)
		if (rows.length <= cap) return null
		if (!depth) return { rows: rows.slice(0, cap), more: rows.length - cap }
		let tops = 0
		let at = -1
		for (let i = 0; i < rows.length; i++) {
			if (depth[rows[i]]) continue
			if (++tops === cap + 1) at = i
		}
		return at < 0 ? null : { rows: rows.slice(0, at), more: tops - cap }
	}
	if (!r.groups) {
		const c = cut(r.rows, null)
		return c ? { ...r, rows: c.rows, all: allRows(r), more: c.more } : r
	}
	if (r.subgroups) {
		// Each sub-group's part of a column is cut on its own. A column draws what its sub-groups draw.
		let more = 0
		const subgroups = r.subgroups.map((s): Subgroup => {
			let waiting = 0
			const groups = s.groups.map((g) => {
				const c = cut(g.rows, g.key, s.key)
				if (!c) return g
				waiting += c.more
				return { ...g, rows: c.rows, all: allRows(g), total: rowCount(g), more: c.more }
			})
			if (!waiting) return s
			more += waiting
			return { ...s, groups, rows: unique(groups.flatMap((g) => g.rows)), all: allRows(s), total: rowCount(s), more: waiting }
		})
		if (!more) return r
		const drawn = new Set(subgroups.flatMap((s) => s.rows))
		const groups = r.groups.map((g) => {
			const rows = g.rows.filter((row) => drawn.has(row))
			return rows.length === g.rows.length ? g : { ...g, rows, all: allRows(g), total: rowCount(g) }
		})
		return { ...r, groups, subgroups, rows: groups.flatMap((g) => g.rows), all: r.groups.flatMap(allRows), more }
	}
	let more = 0
	const groups = r.groups.map((g) => {
		const c = cut(g.rows, g.key)
		if (!c) return g
		more += c.more
		return { ...g, rows: c.rows, all: allRows(g), total: rowCount(g), more: c.more }
	})
	// Every row: the groups' rows as they were, which the rows are when grouping made them (and not
	// sub-items nested in), so what's kept for them (each once, each one's place) still serves.
	const all = !r.depth && !r.groups.some((g) => g.all) ? r.rows : groups.flatMap(allRows)
	return more ? { ...r, groups, rows: groups.flatMap((g) => g.rows), all, more } : r
}

/**
 * The rows a view shows, sorted and grouped, with what sub-items need to know about how it got there.
 *
 * It works on the rows' places in `source.rows` (an Int32Array), reading each field it needs once as
 * a column (core/columns): a filter tests, a search formats and a sort ranks each distinct value
 * once, and the ids are looked up only for what it hands back.
 */
function arrange(source: DataSource, asked: ViewConfig): { result: QueryResult; matched: string[]; idx: Int32Array; stage: Uint8Array | null; keepsEmpty: boolean; repeats: boolean; subgroups?: { groups: RowGroup[]; keepsEmpty: boolean; split: SplitAt } } {
	// This Page (core/view THIS_PAGE) as the page the view sits on; the rules that name it say what
	// the view is about, as its scope does.
	const about = withThisPage(thisPageRules(asked), asked.page)
	const view = viewForPage(asked)
	const byId = new Map(source.fields.map((f) => [f.id, f]))
	const ids = idsOf(source)
	const cols = new Map<string, Dict>()
	/** A field's distinct values and each row's, read once per run. */
	const dict = (field: string): Dict => {
		let d = cols.get(field)
		if (!d) cols.set(field, (d = dictOf(columnOf(source, field))))
		return d
	}
	const reading = (list: FilterItem[], rules: FilterRule[], any = false) => (list.length ? rulesOf(source, byId, list, rules, any) : null)
	const scope = reading(view.scope ?? [], scopeRules(view))
	const plan: Plan = {
		scope,
		// The reader's This Page rules (thisPageRules) leave rows out as filters do, but a page with none
		// of its own rows yet is "Nothing here yet", as a scope that lets none in.
		own: reading(about, about),
		hidden: view.hiddenRows.length ? new Set(view.hiddenRows) : null,
		showHidden: !!view.showHidden,
		filters: reading(view.filters, filterRules(view), view.match === 'any'),
		quick: reading(view.quickFilters ?? [], view.quickFilters ?? []),
		q: view.search.trim().toLowerCase(),
		sorts: sortsOf(source, view.sorts),
	}
	const { idx, rows, counts, stage } = rowsShown(source, ids, plan, dict, (f) => cols.has(f))
	const shown = lastRows.get(source)
	lastRows.set(source, rows)
	if (rows !== ids) notePlaces(rows, ids, idx)
	const inScope = scope || plan.own ? { inScope: plan.own ? counts.own : counts.scope } : {}
	const hiddenCount = counts.hidden
	const filteredOut = counts.view - idx.length

	// A calendar places rows on their dates and a graph by its arrows, so neither groups them.
	const gf = view.group && view.kind !== 'calendar' && view.kind !== 'graph' ? groupField(byId.get(view.group.field), view.group) : undefined
	if (!view.group || !gf) return { result: { rows, groups: null, filteredOut, ...inScope, hidden: hiddenCount }, matched: rows, idx, stage, keepsEmpty: false, repeats: false }

	// While a filter or search narrows the rows, a table leaves out groups it emptied; a board keeps its columns to drop into.
	const narrowed = (!!plan.filters || !!plan.quick || !!plan.q) && view.kind !== 'board'
	const fixes = scope ? scopeFixes(view, source.fields, source.kinds) : []
	const made = makeGroups(source, byId, idx, ids, dict(gf.id), gf, view.group, narrowed, fixes)
	const list = made.groups
	// A board's sub-groups (ViewConfig.subgroup): the same rows by a second property, under its own
	// rule. Not for another layout, nor by the property the view already groups by.
	const sf = view.subgroup && view.kind === 'board' ? groupField(byId.get(view.subgroup.field), view.subgroup) : undefined
	const subgroups = sf && sf.id !== gf.id ? { subgroups: { ...makeGroups(source, byId, idx, ids, dict(sf.id), sf, view.subgroup!, narrowed, fixes), split: { source, key: `${gf.id}\u0000${sf.id}`, repeats: made.repeats } } } : {}
	// With each row's place in them noted (from what makeGroups noted), so placeOf finds it at once.
	const grouped = rowsOf(list)
	if (!made.repeats) onceRows.add(grouped)
	const hiddenGroups = made.hidden.length ? { hiddenGroups: made.hidden } : {}
	return { result: { rows: grouped, groups: list, ...hiddenGroups, filteredOut, ...inScope, hidden: hiddenCount }, matched: rows, idx, stage, keepsEmpty: made.keepsEmpty, repeats: made.repeats, ...subgroups }
}

/** What a view asks of its source's rows, read from its settings: what's left out, and the sort. Null for a part with nothing to say. */
type Plan = { scope: Rules | null; own: Rules | null; hidden: Set<string> | null; showHidden: boolean; filters: Rules | null; quick: Rules | null; q: string; sorts: { f: Field; dir: number }[] }
/** The rows a plan shows, in order (their places in the source's rows, and their ids), how many got how far, and how far each did (core/kept). */
type Shown = { idx: Int32Array; rows: string[]; counts: Counts; stage: Uint8Array | null }

/** Runs a plan over the source's rows: what's kept from before is brought up to date or narrowed when it can be (core/kept), and worked out for every row when not. */
function rowsShown(source: DataSource, ids: readonly string[], plan: Plan, dict: DictOf, read: (field: string) => boolean): Shown {
	const n = ids.length
	const { scope, own, hidden, filters, quick, q, sorts } = plan
	const fields = q ? source.fields.filter((f) => f.type !== 'image' && couldHold(f, q)) : []
	const parts = [scope, own, filters, quick]
	/** What the plan's answers hang on besides the rows, as text; null when they can change with nothing here changing. */
	const settle = (keys: (string | null)[]) => (keys.includes(null) ? null : keys.join('\u0002'))
	/** A property's settings, and for a date the day and time zone its column was read under (now, for one not read yet). */
	const saysOf = (f: Field) => {
		const k = settingsKey(f)
		if (!k || f.type !== 'date') return k
		const col = columnHeld(source, f.id)
		return `${k} ${col === null ? clockKey() : (col ? dictOf(col) : dict(f.id)).vocab.clock}`
	}
	const says = fields.map(saysOf)
	const texts = says.includes(null) ? null : (says as string[])
	// A source growing by parts carries its own work over (searchRows, rankGrown); one that doesn't say how its rows change starts over.
	const told = !!source.column && !!steadyVersion(ids) && !isGrown(ids)
	const rules = told ? settle([...parts.map((r) => (r ? r.key : '')), hidden ? `${plan.showHidden} ${[...hidden].join('\u0000')}` : '']) : null
	const order = rules === null ? null : settle(sorts.map(({ f, dir }) => { const k = saysOf(f); return k && `${dir} ${k}` }))
	const search = (idx: Int32Array) => (rules !== null && texts !== null ? matchRows(source, fields, fields.map((f) => dict(f.id)), idx, q) : searchRows(source, idx, q, dict))
	const everyone = !q && !hidden && parts.every((r) => !r)
	const sift = (idx: Int32Array, stage: Uint8Array, searches = true): Int32Array => {
		const got = (at: Int32Array, how: number) => {
			for (let k = 0; k < at.length; k++) stage[at[k]] |= how
			return at
		}
		// The view's scope comes first: every item of it, whatever `match` says. What it leaves out isn't
		// counted as hidden or filtered out.
		idx = got(narrow(idx, scope, dict), SCOPE)
		if (own) got(narrow(idx, own, dict), OWN)
		if (hidden) {
			const is = hiddenAmong(ids, idx, hidden)
			for (let k = 0; k < idx.length; k++) if (is[k]) stage[idx[k]] |= HIDDEN
			if (!plan.showHidden) idx = picks(idx, is.map((h) => 1 - h))
		}
		got(idx, VIEW)
		// Quick filters apply on top, every one that has its value, whatever `match` says.
		idx = narrow(narrow(idx, filters, dict), quick, dict)
		return got(q && searches ? search(idx) : idx, SHOWN)
	}
	const last = lastRows.get(source)
	/** The rows' ids: the last list again when it's the same rows in the same order. */
	const listOf = (idx: Int32Array) => {
		if (last && isAt(last, ids, idx)) return last
		const out = new Array<string>(idx.length)
		for (let k = 0; k < idx.length; k++) out[k] = ids[idx[k]]
		return out
	}
	const compare = () => (sorts.length ? comparing(source, sorts, dict) : null)
	const arranged = (k: Kept): Shown => {
		// The view's list is anyone's to sort or change: one that was is made again. So is one that isn't the
		// last shown or made from it, which costs less than going over it.
		const near = last && (k.rows === last || (!!steadyVersion(last) && steadyVersion(k.rows)?.from === steadyVersion(last)))
		if (!near || !isAt(k.rows, ids, k.idx)) k.rows = listOf(k.idx)
		return { idx: k.idx, rows: k.rows, counts: k.counts, stage: k.stage }
	}
	const steady = rules !== null && order !== null

	if (steady && texts === null) {
		// A search that reads names kept elsewhere (a ref's) isn't kept: it goes over the rows as they are without it.
		const all = parts.every((r) => !r) && !hidden
		const k = kept(source, { rules, order, q: '', texts: [], sift: all ? (idx) => idx : (idx, stage) => sift(idx, stage, false), compare, read })
		if (k) {
			const idx = searchRows(source, k.idx, q, dict)
			return { idx, rows: listOf(idx), counts: k.counts, stage: k.stage }
		}
	} else if (steady) {
		const k = kept(source, { rules, order, q, texts: texts!, sift, compare, read })
		if (k) return arranged(k)
	}
	const keeps = steady && texts !== null
	const from = keeps ? (wider(source, { rules, order, q, texts }) ?? wider(source, { rules, order: null, q, texts })) : undefined
	let idx: Int32Array
	let stage: Uint8Array | null = null
	let counts: Counts
	let inOrder = from?.order === order
	if (from?.stage) {
		// The same rows let in, by a shorter search or in another order.
		stage = from.stage.slice()
		counts = from.counts
		idx = inOrder ? from.idx : placesAt(stage, SHOWN)
		if (from.q !== q) {
			const sorted = inOrder && sorts.length > 0
			const found = search(sorted ? placesAt(stage, SHOWN) : idx)
			for (let i = 0; i < n; i++) stage[i] &= ~SHOWN
			for (let k = 0; k < found.length; k++) stage[found[k]] |= SHOWN
			idx = sorted ? thoseShown(idx, stage, found.length) : found
		}
	} else {
		// Every row, sorted already: gone over in the source's order, and then the sorted ones that show.
		const sorted = from && sorts.length ? from.idx : null
		let all = sorted && everyone ? sorted : !sorted && from?.idx
		if (!all) {
			all = new Int32Array(n)
			for (let i = 0; i < n; i++) all[i] = i
		}
		if (!everyone) stage = new Uint8Array(n)
		idx = stage ? sift(all, stage) : all
		if (sorted && stage) idx = thoseShown(sorted, stage, idx.length)
		counts = stage ? countOf(stage) : { scope: n, own: n, hidden: 0, view: n }
		// Every row of a source filling in parts (its list `grown` from the one before), in its order:
		// the source's own list, so what's kept for it (each row's place, carried over part to part)
		// serves the view's rows too. Any other list could be changed in place, so the view gets a copy.
		if (idx === all && !sorts.length && isGrown(ids)) return { idx, rows: source.rows, counts, stage }
	}
	let loose = false
	if (!inOrder && sorts.length) ({ idx, loose } = sortIdx(source, idx, sorts, dict))
	const k = { rules: rules!, order: order!, q, texts: texts!, ids: steadyVersion(ids)!, cols: [] as Kept['cols'], idx, rows: listOf(idx), stage, counts }
	// Values the type can't put in order stay as they first show in the column, which any change can change.
	if (keeps && !loose) {
		const by = new Map<string, number>()
		const goes = (f: string, how: number) => by.set(f, (by.get(f) ?? 0) | how)
		for (const { f } of sorts) goes(f.id, read(f.id) && idx.length * FEW_ROWS < dict(f.id).distinct.length ? SORTED | TESTED : SORTED)
		for (const r of parts) for (const f of r?.fields ?? []) goes(f, TESTED)
		for (const f of fields) goes(f.id, SEARCHED)
		for (const [f, as] of by) {
			const how = read(f) || from?.cols.some(([g, , was]) => was & READ && g === f) ? as | READ : as
			const v = goneBy(source, f, how)
			if (v) k.cols.push([f, v, how])
		}
		if (k.cols.length === by.size) keep(source, k)
	}
	return { idx, rows: k.rows, counts, stage }
}
/**
 * The rows of a sorted list that show, as many as the stage says do. A search or a filter goes over the
 * rows in the source's order and this puts what it found in the view's: in the view's own order each
 * value is somewhere else in memory, which takes longer than the test of it.
 */
function thoseShown(sorted: Int32Array, stage: Uint8Array, count: number): Int32Array {
	if (count === sorted.length) return sorted
	const out = new Int32Array(count)
	for (let k = 0, o = 0; o < count; k++) if (stage[sorted[k]] & SHOWN) out[o++] = sorted[k]
	return out
}
/** The places a stage marks, in the source's order. */
function placesAt(stage: Uint8Array, how: number): Int32Array {
	let n = 0
	for (let i = 0; i < stage.length; i++) if (stage[i] & how) n++
	const out = new Int32Array(n)
	for (let i = 0, k = 0; i < stage.length; i++) if (stage[i] & how) out[k++] = i
	return out
}
function countOf(stage: Uint8Array): Counts {
	const c = { scope: 0, own: 0, hidden: 0, view: 0 }
	for (let i = 0; i < stage.length; i++) {
		const got = stage[i]
		if (got & SCOPE) c.scope++
		if (got & OWN) c.own++
		if (got & HIDDEN) c.hidden++
		if (got & VIEW) c.view++
	}
	return c
}
/** Which of the rows at `idx` are among `hidden`'s ids (1). */
function hiddenAmong(ids: readonly string[], idx: Int32Array, hidden: Set<string>): Uint8Array {
	const out = new Uint8Array(idx.length)
	const at = hidden.size * 8 < idx.length ? placesKnown(ids) : undefined
	if (at) {
		const is = new Uint8Array(ids.length)
		for (const id of hidden) {
			const i = at.get(id)
			if (i !== undefined) is[i] = 1
		}
		for (let k = 0; k < idx.length; k++) out[k] = is[idx[k]]
	} else for (let k = 0; k < idx.length; k++) if (hidden.has(ids[idx[k]])) out[k] = 1
	return out
}
/**
 * The last search, per source: a keystroke that adds to the query looks only among the rows the
 * shorter one found, when nothing else changed (the same rows in, the same columns, the same field settings).
 */
const lastSearch = new WeakMap<DataSource, { q: string; input: Int32Array; dicts: (Dict | null)[]; keys: (string | null)[]; out: Int32Array }>()
/**
 * The rows the source's last query showed: the same rows in the same order come back as the same
 * list, so what's worked out from it (the table's places by id, the totals) isn't worked out again.
 * Checked id by id, so a source that reorders its rows in place still gets a new list.
 */
const lastRows = new WeakMap<DataSource, string[]>()
const sameIdx = (a: Int32Array, b: Int32Array) => {
	if (a === b) return true
	if (a.length !== b.length) return false
	for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return false
	return true
}

/** A field with fewer distinct values than one per this many rows left to test has them all tested first, and is passed over when none holds the search. */
const ROWS_PER_VALUE = 4

/** The rows any of whose values (as text, any case) holds `q`. Each field's distinct values are formatted once. */
function searchRows(source: DataSource, idx: Int32Array, q: string, dict: (field: string) => Dict): Int32Array {
	const fields = source.fields.filter((f) => f.type !== 'image')
	// Null for a field whose text can't hold the search (could-hold): its column isn't read.
	const dicts = fields.map((f) => (couldHold(f, q) ? dict(f.id) : null))
	// A field's settings change its text (a number's decimals): the last search's rows no longer hold.
	const keys = fields.map(settingsKey)
	const was = lastSearch.get(source)
	const like = !!was && was.dicts.length === dicts.length && was.keys.every((k, i) => k === keys[i])
	const match = (from: Int32Array) => matchRows(source, fields.filter((_, k) => dicts[k]), dicts.filter((d) => d !== null), from, q)
	let out: Int32Array
	if (like && was.q === q && was.dicts.every((d, k) => (d && dicts[k] ? grewTo(d, dicts[k]) : d === dicts[k])) && startsWith(idx, was.input)) {
		// Rows came in after the ones searched last time (a source filling in parts): only they are tested.
		const more = match(idx.subarray(was.input.length))
		out = new Int32Array(was.out.length + more.length)
		out.set(was.out)
		out.set(more, was.out.length)
	} else {
		const narrow = like && q.startsWith(was.q) && sameIdx(was.input, idx) && was.dicts.every((d, k) => !dicts[k] || d === dicts[k])
		out = match(narrow ? was.out : idx)
	}
	lastSearch.set(source, { q, input: idx, dicts, keys, out })
	return out
}
/** Whether each distinct value holds the search: 0 not tested yet, 1 holds it, 2 doesn't. Kept with the column's values, so only new ones are tested when it changes. */
function memoOf(d: Dict, f: Field, q: string): Uint8Array {
	const key = settingsKey(f)
	const n = d.distinct.length
	const kept = key === null ? undefined : d.vocab.match
	const like = kept?.q === q && kept.key === key
	if (like && kept.memo.length >= n) return kept.memo
	const memo = new Uint8Array(n)
	if (like) memo.set(kept.memo)
	if (key !== null) d.vocab.match = { key, q, memo }
	return memo
}
/** Which of `from`'s rows hold `q` in any field: a field at a time over the rows no field has matched yet, a tight loop rather than a call per row and field. */
function matchRows(source: DataSource, fields: Field[], dicts: Dict[], from: Int32Array, q: string): Int32Array {
	const n = from.length
	const hit = new Uint8Array(n)
	let left = n
	for (let k = 0; k < fields.length && left; k++) {
		const d = dicts[k]
		const slot = d.slot
		const text = lowerTextOf(d, fields[k], source)
		const memo = memoOf(d, fields[k], q)
		if (d.distinct.length * ROWS_PER_VALUE < left) {
			let any = false
			for (let s = 0; s < memo.length; s++) {
				let m = memo[s]
				if (!m) memo[s] = m = text(s).includes(q) ? 1 : 2
				if (m === 1) any = true
			}
			if (!any) continue
		}
		for (let j = 0; j < n; j++) {
			if (hit[j]) continue
			const s = slot[from[j]]
			let m = memo[s]
			if (!m) memo[s] = m = text(s).includes(q) ? 1 : 2
			if (m === 1) (hit[j] = 1), left--
		}
	}
	if (!left) return from
	const out = new Int32Array(n - left)
	for (let j = 0, o = 0; j < n; j++) if (hit[j]) out[o++] = from[j]
	return out
}

/**
 * The rows in the order of the sort rules: each rule ranks its field's distinct values once (the
 * type's `compare` runs only between those), then the rows are put in order by those ranks with a
 * counting sort per rule, last rule first, each keeping the order the rows came in for ties: what
 * sortRows gives (empty values last whichever way, ties in the order given).
 */
function sortIdx(source: DataSource, idx: Int32Array, sorts: Plan['sorts'], dict: DictOf): { idx: Int32Array; loose: boolean } {
	let out = idx
	let loose = false
	if (idx.length < 2) return { idx, loose }
	for (let r = sorts.length - 1; r >= 0; r--) {
		const { f, dir } = sorts[r]
		let d = dict(f.id)
		// A relation, or a kind of the app's own: its order is never sure, so it's worked out from the column as it is.
		if (!d.plain && settingsKey(f) === null) d = plainDictOf(columnOf(source, f.id))
		let ranks = rankDistinct(source, d, f, out)
		// Values the type can't put in order (NaN) stay in the order they first show in the column.
		if (ranks.loose) loose = true
		if (ranks.loose && !d.plain) ranks = rankDistinct(source, (d = plainDictOf(columnOf(source, f.id))), f, out)
		const { rank, blank, count } = ranks
		// Each distinct value's place: its rank (turned round for descending), empty values after all.
		const key = new Int32Array(d.distinct.length)
		for (let s = 0; s < key.length; s++) key[s] = blank[s] ? count : dir > 0 ? rank[s] : count - 1 - rank[s]
		const counts = new Int32Array(count + 2)
		for (let k = 0; k < out.length; k++) counts[key[d.slot[out[k]]] + 1]++
		for (let c = 1; c < counts.length; c++) counts[c] += counts[c - 1]
		const next = new Int32Array(out.length)
		for (let k = 0; k < out.length; k++) {
			const i = out[k]
			next[counts[key[d.slot[i]]]++] = i
		}
		out = next
	}
	return { idx: out, loose }
}
/**
 * Compares two rows by the sort rules as sortIdx puts them, ties by their places: by the ranks kept
 * with the columns, or value by value when some have none yet (a few rows don't pay for ranking).
 * NaN when a type can't say which goes first.
 */
function comparing(source: DataSource, sorts: Plan['sorts'], dict: DictOf): (i: number, j: number) => number {
	const by = sorts.map(({ f, dir }) => {
		const d = dict(f.id)
		const { slot, distinct, vocab } = d
		const t = typeOf(f, source.kinds)
		takeUp(d, SORTED)
		const ranks = vocab.kept.get('ranks') as Ranks | undefined
		const rank = ranks && ranks.key === settingsKey(f) && !ranks.loose && ranks.blank.length >= distinct.length ? ranks.rank : null
		return { slot, distinct, dir, rank, compare: (a: number, b: number) => t.compare(distinct[a], distinct[b], f) }
	})
	return (i, j) => {
		for (const { slot, distinct, dir, rank, compare } of by) {
			const a = slot[i]
			const b = slot[j]
			if (a === b) continue
			const blank = isEmpty(distinct[a])
			if (blank !== isEmpty(distinct[b])) return blank ? 1 : -1
			const c = blank ? 0 : rank ? rank[a] - rank[b] : compare(a, b)
			if (c) return c * dir
			if (c !== c) return c
		}
		return i - j
	}
}

/**
 * Rows to distinct values: under this many distinct values per row sorted, a sort ranks only the
 * values those rows hold (a search's few matches in a column of a million dates), not every one.
 */
const FEW_ROWS = 4
/**
 * Ranks of every distinct value, kept with the column's values while the field's settings stay the
 * same (core/columns' settingsKey), with the filled values in order (`order`, `same[j]` when
 * `order[j]` equals the one before) so a column with new values sorts in only those.
 */
type Ranks = {
	key: string
	rank: Int32Array
	blank: Uint8Array
	count: number
	order: Int32Array
	same: Uint8Array
	/** Whether the type couldn't say which of two values goes first (its `compare` gave NaN, or it isn't one known to be consistent): their order is the one they came in. */
	loose: boolean
}
/**
 * The distinct values' ranks (equal values share one) among the non-empty ones, which are `count`
 * many ranks: of every value, or only of those `idx`'s rows hold when they're few (FEW_ROWS).
 */
function rankDistinct(source: DataSource, d: Dict, f: Field, idx: Int32Array): Ranks {
	const key = settingsKey(f)
	const n = d.distinct.length
	const few = idx.length * FEW_ROWS < n
	// A few rows' values are compared as they are now, every time.
	if (!few) takeUp(d, SORTED)
	else if (!standing(d, true)) d.vocab.kept.delete('ranks')
	const kept = key === null ? undefined : (d.vocab.kept.get('ranks') as Ranks | undefined)
	const t = typeOf(f, source.kinds)
	const cmp = (a: number, b: number) => t.compare(d.distinct[a], d.distinct[b], f)
	if (kept && kept.key === key) {
		if (kept.blank.length >= n) return kept
		const ranks = rankGrown(d, f, kept, cmp)
		d.vocab.kept.set('ranks', ranks)
		return ranks
	}
	const blank = new Uint8Array(n)
	const filled: number[] = []
	const take = (s: number) => {
		if (isEmpty(d.distinct[s])) blank[s] = 1
		else filled.push(s)
	}
	if (few) {
		const seen = new Uint8Array(n)
		for (let k = 0; k < idx.length; k++) {
			const s = d.slot[idx[k]]
			if (!seen[s]) (seen[s] = 1), take(s)
		}
	} else for (let s = 0; s < n; s++) take(s)
	const unsure = key !== null && unsureOf(d, f, filled)
	const many = key !== null && !unsure && filled.length >= ROUGH_FROM ? sortsAsText(f) : null
	const order = Int32Array.from((many ? roughly(filled, (s) => many.text(d.distinct[s]), many.compare) : filled).sort(cmp))
	const same = new Uint8Array(order.length)
	// A ref's names and a kind's own compare can't be known to agree with themselves.
	let loose = key === null || unsure
	for (let j = 1; j < order.length; j++) {
		const c = cmp(order[j - 1], order[j])
		same[j] = c === 0 ? 1 : 0
		if (Number.isNaN(c)) loose = true
	}
	const out: Ranks = { key: key ?? '', blank, order, same, loose, ...ranksOf(order, same, n) }
	if (key !== null && !few) d.vocab.kept.set('ranks', out)
	return out
}
/** Whether any of these values is a text whose place depends on what it's compared with (`digitsOfItsOwn`). */
function unsureOf(d: Dict, f: Field, slots: readonly number[]): boolean {
	const as = sortsAsText(f)
	return !!as && slots.some((s) => digitsOfItsOwn(as.text(d.distinct[s])))
}
/** Each value's rank from the values in order. */
function ranksOf(order: Int32Array, same: Uint8Array, n: number): { rank: Int32Array; count: number } {
	const rank = new Int32Array(n)
	let r = -1
	for (let j = 0; j < order.length; j++) rank[order[j]] = same[j] ? r : ++r
	return { rank, count: r + 1 }
}
/**
 * A grown dict's ranks from the ones before it: its new values sorted and each placed among the old
 * by a binary search (after the old ones it equals), then the ranks counted again. The new values
 * cost their sort; the rest is a pass over whole numbers.
 */
function rankGrown(d: Dict, f: Field, prev: Ranks, cmp: (a: number, b: number) => number): Ranks {
	const n = d.distinct.length
	const from = prev.blank.length
	const blank = new Uint8Array(n)
	blank.set(prev.blank)
	const added: number[] = []
	for (let s = from; s < n; s++) {
		if (isEmpty(d.distinct[s])) blank[s] = 1
		else added.push(s)
	}
	added.sort(cmp)
	const old = prev.order
	const order = new Int32Array(old.length + added.length)
	const same = new Uint8Array(order.length)
	let loose = prev.loose || unsureOf(d, f, added)
	let o = 0
	let j = 0
	for (const s of added) {
		// The first old value after s: s goes after every old value it equals.
		let lo = o
		let hi = old.length
		while (lo < hi) {
			const mid = (lo + hi) >> 1
			if (cmp(old[mid], s) <= 0) lo = mid + 1
			else hi = mid
		}
		// Old values keep their flags: the one after s was after an equal or lower value, and is higher than s.
		for (; o < lo; o++, j++) (order[j] = old[o]), (same[j] = prev.same[o])
		order[j] = s
		const c = j > 0 ? cmp(order[j - 1], s) : -1
		same[j] = c === 0 ? 1 : 0
		// Two values it can't compare are side by side: s before the old one, or after it.
		if (Number.isNaN(c) || (o < old.length && Number.isNaN(cmp(s, old[o])))) loose = true
		j++
	}
	for (; o < old.length; o++, j++) (order[j] = old[o]), (same[j] = prev.same[o])
	return { key: prev.key, blank, order, same, loose, ...ranksOf(order, same, n) }
}

/**
 * The rows' groups by a field, as a group rule asks: the order, the empty groups, the folded ones.
 * `narrowed`: a filter or search is narrowing the rows of a layout that then drops the groups it
 * emptied. `fixes`: the values the view's scope fixes (scopeFixes), which leave no other group to offer.
 */

function makeGroups(source: DataSource, byId: Map<string, Field>, idx: Int32Array, ids: readonly string[], d: Dict, of: Field, rule: GroupRule, narrowed: boolean, fixes: { field: string; value: Value }[]): { groups: RowGroup[]; hidden: RowGroup[]; keepsEmpty: boolean; repeats: boolean } {
	const gf = plainField(of)
	const t = typeOf(gf, source.kinds)
	const collapsed = new Set(rule.collapsed)
	const made = groupRows(source, idx, ids, d, gf, t, of)
	const repeats = made.repeats
	const groups = new Map<string, RowGroup>()
	for (const g of made.groups.values()) groups.set(g.key, { key: g.key, label: g.label, hue: g.hue, rows: g.rows, collapsed: collapsed.has(g.key) })
	// Groups follow the type's order (a choice's options), and keep empty ones there unless hidden.
	// A type with no order of its own may still list its groups (a ref's things, RefResolver.groupList).
	const order = t.groupOrder?.(gf)
	const keeps = !rule.hideEmpty && (!narrowed || !!rule.keepEmpty)
	const offered = keeps ? (order ?? t.groupList?.(gf)) : undefined
	// A scope that fixes this property's value ("Status is Done") leaves no other group to offer.
	const fixed = fixes.find((v) => v.field === gf.id)
	if (offered) {
		const allowed = fixed && new Set(t.groups(fixed.value, gf).map((k) => k.key))
		for (const key of offered) {
			if (groups.has(key) || (allowed && !allowed.has(key))) continue
			// What the key is called: the type says (a checkbox's "Checked", a kind's own groups), else the key is read as a value.
			const k = t.groupOf ? t.groupOf(key, gf) : t.groups(key, gf)[0]
			if (k) groups.set(key, { key, label: k.label, hue: k.hue, rows: [], collapsed: collapsed.has(key) })
		}
	}
	// keepEmpty offers the "No …" group as well, empty or not, where a row can be without a value (a checkbox never is).
	if (keeps && rule.keepEmpty && !fixed && !groups.has(NO_GROUP) && !t.groups(null, gf).length) groups.set(NO_GROUP, { key: NO_GROUP, label: `No ${gf.name}`, rows: [], collapsed: collapsed.has(NO_GROUP) })
	/** Each key's place in the type's order (the first, should one repeat), before all of them when it has none. */
	const ranks = order && new Map(order.map((k, i) => [k, i] as const).reverse())
	const rank = (k: string) => (k === NO_GROUP ? Infinity : (ranks?.get(k) ?? -1))
	let list = [...groups.values()]
	if (order) list.sort((a, b) => rank(a.key) - rank(b.key))
	else {
		// Without a set order, groups sort like their values (dates and numbers ascending), "No …" last.
		// An empty group (one the type listed) sorts by its key, the value it stands for.
		const firstValue = (g: RowGroup) => (g.rows.length ? source.cell(g.rows[0], gf.id).value : g.key)
		list.sort((a, b) => (a.key === NO_GROUP ? 1 : b.key === NO_GROUP ? -1 : t.compare(firstValue(a), firstValue(b), gf)))
	}
	list = orderGroups(list, rule.order, source, byId)
	if (rule.noValue === 'first') list = [...list.filter((g) => g.key === NO_GROUP), ...list.filter((g) => g.key !== NO_GROUP)]
	if (rule.hideEmpty) list = list.filter((g) => g.rows.length)
	// Groups hidden one by one (GroupRule.hidden) go, rows and all; a board lists them at its end to bring back.
	const hide = rule.hidden?.length ? new Set(rule.hidden) : null
	const hidden = hide ? list.filter((g) => hide.has(g.key)) : []
	if (hide) list = list.filter((g) => !hide.has(g.key))
	return { groups: list, hidden, keepsEmpty: !!offered || (keeps && !!rule.keepEmpty), repeats }
}

/** Orders groups (already in the property's own order) by the view's group order; "No …" stays last. */
function orderGroups(list: RowGroup[], o: GroupOrder | undefined, source: DataSource, byId: Map<string, Field>): RowGroup[] {
	if (!o || o.by === 'default') {
		if (o?.dir !== 'desc') return list
		// The property's own order turned around (New → Old); "No …" stays last.
		const none = list.filter((g) => g.key === NO_GROUP)
		return [...list.filter((g) => g.key !== NO_GROUP).reverse(), ...none]
	}
	const dir = o.dir === 'desc' ? -1 : 1
	const byName = (a: RowGroup, b: RowGroup) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' })
	let cmp: (a: RowGroup, b: RowGroup) => number
	if (o.by === 'manual') {
		const at = new Map((o.keys ?? []).map((k, i) => [k, i]))
		const rank = (g: RowGroup) => at.get(g.key) ?? Infinity
		cmp = (a, b) => rank(a) - rank(b)
	} else if (o.by === 'name') cmp = (a, b) => byName(a, b) * dir
	else {
		const f = o.field ? byId.get(o.field) : undefined
		if (o.by === 'summary' && (!f || !o.kind)) return list
		const val = new Map<string, number | string | null>()
		for (const g of list) {
			val.set(g.key, o.by === 'count' ? g.rows.length : summaryValue(source, g.rows, f!, o.kind!))
			if (o.by === 'summary') g.measure = `${summariesFor(f!, source.kinds).find((k) => k.id === o.kind)?.label ?? ''} ${summarize(source, g.rows, f!, o.kind!)}`.trim()
		}
		cmp = (a, b) => {
			const va = val.get(a.key) ?? null
			const vb = val.get(b.key) ?? null
			// A group with nothing to summarize goes after those that have a value, whichever way.
			if (va === null || vb === null) return va === vb ? byName(a, b) : va === null ? 1 : -1
			const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb))
			return c * dir || byName(a, b)
		}
	}
	return [...list].sort((a, b) => (a.key === NO_GROUP ? 1 : b.key === NO_GROUP ? -1 : cmp(a, b)))
}

/** The result with its groups in `keys`' order (groups not in it follow, in their own order): how a view keeps its groups still while you work. */
export function holdGroupOrder(r: QueryResult, keys: string[]): QueryResult {
	if (!r.groups) return r
	const at = new Map(keys.map((k, i) => [k, i]))
	const held = (list: RowGroup[]) => list.map((g, i) => ({ g, i })).sort((a, b) => (at.get(a.g.key) ?? keys.length + a.i) - (at.get(b.g.key) ?? keys.length + b.i)).map((x) => x.g)
	const groups = held(r.groups)
	// A board's sub-groups keep their columns in the same order.
	const subgroups = r.subgroups ? { subgroups: r.subgroups.map((s) => ({ ...s, groups: held(s.groups) })) } : {}
	const rows = rowsOf(groups)
	if (onceRows.has(r.rows)) onceRows.add(rows)
	return { ...r, groups, ...subgroups, rows, ...(r.all ? { all: groups.flatMap(allRows) } : {}) }
}

/**
 * The last few walks of a board's sub-groups (visibleRows): the columns walked (`sig`, their keys),
 * each column's rows, and those of them not in a column before it.
 */
const subWalks: { sig: string; cells: readonly string[][]; first: string[][] }[] = []
/**
 * A board's rows sub-group by sub-group, each column by column, folded ones left out, each row
 * once where it first shows. When the same columns only gained rows at their ends (a part in),
 * only those rows are looked for in the columns before: a row new to the view is in no column
 * it wasn't added to, and the rest are where they were. A column empty before counts as gaining
 * all it has: had a row in it been in the view before, every column would be new (splitSubgroups).
 */
function subgroupRows(subgroups: readonly Subgroup[]): string[] {
	const cells: string[][] = []
	const keys: string[] = []
	for (const s of subgroups) if (!s.collapsed) for (const g of s.groups) if (!g.collapsed) cells.push(g.rows), keys.push(`${s.key}\u0000${g.key}`)
	const sig = keys.join('\u0001')
	// One that these columns grew from (a part in): a column empty then counts as grown.
	const grewFrom = (w: (typeof subWalks)[number]) => w.sig === sig && w.cells.length === cells.length && cells.every((c, k) => !w.cells[k].length || sameOrGrown(w.cells[k], c))
	const at = subWalks.findIndex(grewFrom)
	const was = at < 0 ? undefined : subWalks.splice(at, 1)[0]
	let first: string[][]
	if (was) {
		const seen = new Set<string>()
		first = cells.map((c, k) => {
			const before = was.cells[k]
			const out = was.first[k]
			if (c === before) return out
			const added: string[] = []
			for (let i = before.length; i < c.length; i++) if (!seen.has(c[i])) seen.add(c[i]), added.push(c[i])
			return added.length ? out.concat(added) : out
		})
	} else {
		const seen = new Set<string>()
		first = cells.map((c) => c.filter((row) => !seen.has(row) && !!seen.add(row)))
	}
	subWalks.unshift({ sig, cells, first })
	if (subWalks.length > 4) subWalks.pop()
	let n = 0
	for (const f of first) n += f.length
	const out = new Array<string>(n)
	n = 0
	for (const f of first) for (let i = 0; i < f.length; i++) out[n++] = f[i]
	return out
}

/**
 * The rows a view shows, in order, leaving out collapsed groups: what keyboard moves and range
 * selection walk. A row in two groups (a multi-choice) counts once, where it first shows. A board
 * with sub-groups is walked sub-group by sub-group, each one column by column, folded ones left out.
 * Grouped rows known to show each row once (core/once-rows) are taken as they are.
 */
export const visibleRows = (r: QueryResult) => {
	if (r.subgroups) return subgroupRows(r.subgroups)
	if (!r.groups) return r.rows
	if (onceRows.has(r.rows) && !r.groups.some((g) => g.collapsed)) return r.rows
	// From what grouping noted: a pass over numbers, each row's place in the list noted too.
	return onceIn(r.groups, true) ?? [...new Set(r.groups.flatMap((g) => (g.collapsed ? [] : g.rows)))]
}
