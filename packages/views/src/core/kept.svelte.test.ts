// A view's rows are kept and brought up to date with what changed (core/kept), rather than filtered,
// searched and sorted again for every row. The same rows, order and counts as going row by row, through
// edits, adds, deletes, moves, undo and changes to the view; and one edit's work stays one row's.
import { flushSync } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemorySource, type MemoryRow } from '../sources/memory.svelte'
import { placeOf, runQuery } from './query'
import { summariesFor, summarize, SUMMARIES, summaryValue } from './summary'
import { formatValue, isEmpty, NO_GROUP, TYPES, typeOf } from './types'
import { isFilterGroup, makeView, type FilterItem, type GroupOrder, type ViewConfig } from './view'
import type { Field, Value } from './model'

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'Count', type: 'number' },
	{ id: 'day', name: 'Day', type: 'date' },
	{ id: 'kind', name: 'Kind', type: 'choice', options: ['a', 'b', 'c'].map((id) => ({ id, label: `Kind ${id}` })) },
	{ id: 'tags', name: 'Tags', type: 'multi', options: ['x', 'y'].map((id) => ({ id, label: id.toUpperCase() })) },
	{ id: 'note', name: 'Note', type: 'text', formula: '{Name} {Count}' },
]
let seed = 11
const rnd = (n: number) => ((seed = (seed * 16807) % 2147483647), seed % n)
const pick = <T>(of: readonly T[]): T => of[rnd(of.length)]
const VALUES: Record<string, readonly Value[]> = {
	name: ['Ann', 'ann', 'Émile', 'emile', 'Zoë', 'item 2', 'item 10', '', null, 'été 😀', 'שלום'],
	n: [0, -0, 1, 2, 10, 2.5, null, 'ten', 1e21],
	day: ['2026-03-08', '2026-03-08T09:59:00Z', '2026-11-01T06:30:00.000Z', '2025-01-01', null, 'soon'],
	// Two options that aren't in the list: the type can't say which goes first.
	kind: ['a', 'b', 'c', 'gone', 'lost', null],
	tags: [['x'], ['y'], ['x', 'y'], [], ['y', 'x'], ['x', 'x'], ['y', 'x', 'y'], null],
}
const value = (field: string) => pick(VALUES[field])
const row = (id: string): MemoryRow => ({ id, values: Object.fromEntries(Object.keys(VALUES).flatMap((f) => (rnd(6) ? [[f, value(f)]] : []))) })
const rule = (k: number): FilterItem => {
	if (!rnd(5)) return { id: `g${k}`, match: pick(['all', 'any'] as const), rules: [rule(k * 10 + 1), rule(k * 10 + 2)] }
	const field = pick(Object.keys(VALUES))
	const op = pick(TYPES[FIELDS.find((f) => f.id === field)!.type].ops)
	return { id: `r${k}`, field, op: op.id, value: field === 'tags' ? 'x' : op.argKind === 'range' ? '2025-01-01..2026-03-08' : value(field) }
}

const ORDERS: (GroupOrder | undefined)[] = [undefined, { by: 'default', dir: 'desc' }, { by: 'name' }, { by: 'count', dir: 'desc' }, { by: 'summary', kind: 'sum', field: 'n' }, { by: 'summary', kind: 'latest', field: 'day', dir: 'desc' }]

/** What the view shows, each row tested and each pair compared on its own. */
function plainly(s: MemorySource, v: ViewConfig) {
	const of = (r: string, f: string) => s.cell(r, f).value
	const passes = (r: string, x: FilterItem): boolean | null => {
		if (isFilterGroup(x)) {
			const said = x.rules.map((y) => passes(r, y)).filter((p) => p !== null)
			return said.length ? (x.match === 'any' ? said.includes(true) : !said.includes(false)) : null
		}
		const f = s.fields.find((y) => y.id === x.field)!
		const op = typeOf(f).ops.find((o) => o.id === x.op)!
		return op.arg && isEmpty(x.value ?? null) ? null : op.test(of(r, x.field), x.value ?? null, f)
	}
	const all = (r: string, list: FilterItem[] = [], any = false) => {
		const said = list.map((x) => passes(r, x)).filter((p) => p !== null)
		return !said.length || (any ? said.includes(true) : !said.includes(false))
	}
	const scoped = s.rows.filter((r) => all(r, v.scope))
	const inView = scoped.filter((r) => v.showHidden || !v.hiddenRows.includes(r))
	const q = v.search.trim().toLowerCase()
	const shown = inView.filter((r) => all(r, v.filters, v.match === 'any') && all(r, v.quickFilters) && (!q || s.fields.some((f) => formatValue(of(r, f.id), f).toLowerCase().includes(q))))
	const at = new Map(s.rows.map((r, i) => [r, i]))
	// Values a type can't tell apart by order come as they first show in the column.
	const first = new Map(v.sorts.map(({ field }) => [field, new Map<string, number>()]))
	for (const [field, seen] of first) for (const r of s.rows) if (!seen.has(JSON.stringify(of(r, field)))) seen.set(JSON.stringify(of(r, field)), seen.size)
	const rows = [...shown].sort((a, b) => {
		for (const { field, dir } of v.sorts) {
			const [x, y] = [of(a, field), of(b, field)]
			if (isEmpty(x) !== isEmpty(y)) return isEmpty(x) ? 1 : -1
			if (isEmpty(x)) continue
			let c = TYPES[s.fields.find((f) => f.id === field)!.type].compare(x, y, s.fields.find((f) => f.id === field)!)
			if (Number.isNaN(c)) c = first.get(field)!.get(JSON.stringify(x))! - first.get(field)!.get(JSON.stringify(y))!
			if (c) return dir === 'asc' ? c : -c
		}
		return at.get(a)! - at.get(b)!
	})
	const hidden = scoped.filter((r) => v.hiddenRows.includes(r)).length
	return { rows, filteredOut: inView.length - shown.length, hidden, scoped: scoped.length }
}

describe('a view kept up to date', () => {
	afterEach(() => vi.restoreAllMocks())

	it('goes by the day it is now', () => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 30, 12) })
		const s = new MemorySource([{ id: 'day', name: 'Day', type: 'date', dateFormat: 'hide-year' }, { id: 'n', name: 'N', type: 'number' }], ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'].map((day, i) => ({ id: `r${i}`, values: { day, n: i } })), { raw: true })
		const grouped = [makeView(s.fields, { group: { field: 'day', collapsed: [], dateBy: 'relative' } }), makeView(s.fields, { group: { field: 'day', collapsed: [], dateBy: 'relative' }, sorts: [{ field: 'n', dir: 'desc' }] })]
		// A date's year shows only when it isn't this one.
		const searched = [makeView(s.fields, { search: '2026' }), makeView(s.fields, { search: '2027', sorts: [{ field: 'day', dir: 'desc' }] })]
		const say = (of: MemorySource, views: ViewConfig[]) => views.map((v) => { const r = runQuery(of, v); return { rows: r.rows, groups: r.groups?.map((g) => [g.label, g.rows]) } })
		const afresh = () => new MemorySource($state.snapshot(s.fields) as Field[], s.data.map((r) => ({ id: r.id, values: { ...r.values } })), { raw: true })
		const seen = [JSON.stringify(say(s, grouped))]
		for (const [change, dates] of [
			[() => {}],
			[() => s.write([{ row: 'r4', field: 'day', value: '2027-01-02' }]), true],
			[() => s.write([{ row: 'r0', field: 'n', value: 9 }])],
			[() => s.moveRows(['r1'], 3), true],
		] as [() => void, boolean?][]) {
			say(s, searched)
			vi.setSystemTime(Date.now() + 86_400_000)
			change()
			// Groups follow the day itself; what a date reads as, the next change to its column.
			const views = dates ? [...grouped, ...searched] : grouped
			expect(say(s, views)).toEqual(say(afresh(), views))
			seen.push(JSON.stringify(say(s, grouped)))
		}
		expect(new Set(seen).size).toBe(5)
		vi.useRealTimers()
	})

	it('shows what going row by row does, whatever changed in between', () => {
		for (let round = 0; round < 4; round++) {
			const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 50 }, (_, i) => row(`r${i}`)), { raw: true })
			const v = makeView(s.fields, {})
			let id = 0
			const steps: Record<string, () => void> = {
				write: () => s.write(Array.from({ length: 1 + rnd(3) }, () => { const field = pick(Object.keys(VALUES)); return { row: pick(s.rows), field, value: value(field) } })),
				add: () => void s.addRow(rnd(s.rows.length + 1)),
				put: () => s.put(row(rnd(2) ? pick(s.rows) : `p${++id}`), { at: rnd(10) }),
				remove: () => s.removeRows([pick(s.rows)]),
				move: () => s.moveRows([pick(s.rows), pick(s.rows)], rnd(s.rows.length - 2)),
				undo: () => s.undo(),
				redo: () => s.redo(),
				sort: () => (v.sorts = Array.from({ length: rnd(4) }, () => ({ field: pick(Object.keys(VALUES)), dir: pick(['asc', 'desc'] as const) }))),
				flip: () => (v.sorts = v.sorts.map((x) => ({ ...x, dir: x.dir === 'asc' ? 'desc' : 'asc' }))),
				filter: () => ((v.filters = Array.from({ length: rnd(4) }, (_, k) => rule(k + 1))), (v.match = pick(['all', 'any'] as const))),
				scope: () => (v.scope = rnd(2) ? [rule(8)] : undefined),
				search: () => (v.search = pick(['', 'a', 'an', 'ann', 'n', '2', '10', 'kind a', 'mar'])),
				hide: () => ((v.hiddenRows = rnd(3) ? [pick(s.rows), pick(s.rows)] : []), (v.showHidden = !rnd(3))),
				option: () => { const f = s.fields[3]; f.options = [...f.options!].reverse() },
				group: () => (v.group = rnd(5) ? { field: pick(Object.keys(VALUES)), collapsed: [], order: pick(ORDERS), hideEmpty: !rnd(2) } : null),
			}
			for (let k = 0; k < 40; k++) {
				const step = pick(Object.keys(steps))
				steps[step]()
				const r = runQuery(s, v)
				const want = plainly(s, v)
				// With groups, theirs in turn: a row in two of them twice.
				const shown = r.groups?.flatMap((g) => g.rows) ?? want.rows
				expect({ rows: r.rows, filteredOut: r.filteredOut, hidden: r.hidden }, `${round}/${k} ${step} ${JSON.stringify(v)}`).toEqual({ rows: shown, filteredOut: want.filteredOut, hidden: want.hidden })
				if (r.inScope !== undefined) expect(r.inScope).toBe(want.scoped)
				const place = placeOf(r.rows)
				for (const x of [pick(s.rows), pick(s.rows)]) expect(place(x) < 0 ? null : r.rows[place(x)]).toBe(r.rows.includes(x) ? x : null)
				if (r.groups) {
					const by = s.fields.find((f) => f.id === v.group!.field)!
					const inGroups = new Map<string, string[]>()
					for (const x of want.rows) {
						const keys = typeOf(by).groups(s.cell(x, by.id).value, by).map((g) => g.key)
						for (const key of keys.length ? keys : [NO_GROUP]) inGroups.set(key, [...(inGroups.get(key) ?? []), x])
					}
					expect(new Map(r.groups.filter((g) => g.rows.length).map((g) => [g.key, g.rows])), `${round}/${k} ${step} groups`).toEqual(inGroups)
					// Their names, order, measures and empty ones: as over rows that were never anything else.
					const fresh = new MemorySource($state.snapshot(s.fields) as Field[], $state.snapshot(s.data) as MemoryRow[], { raw: true })
					expect(r.groups).toEqual(runQuery(fresh, v).groups)
					for (const g of r.groups) expect(g.rows.map(placeOf(g.rows))).toEqual(g.rows.map((_, i) => i))
				}
				for (const rows of [r.rows, ...(r.groups ?? []).slice(0, 2).map((g) => g.rows)]) {
					const f = pick(s.fields)
					for (const sum of summariesFor(f)) expect(summarize(s, rows, f, sum.id), `${round}/${k} ${step} ${sum.id} of ${f.id}`).toBe(SUMMARIES.find((x) => x.id === sum.id)!.run(rows.map((x) => s.cell(x, f.id).value), f))
				}
			}
		}
	})

	it('wakes its reader for every column it goes by, read just now or for the answer it was made from', () => {
		for (let round = 0; round < 50; round++) {
			const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: pick([1, 3, 6]) }, (_, i) => row(`r${i}`)), { raw: true })
			const v = $state(makeView(s.fields, { sorts: [{ field: 'n', dir: 'asc' }], filters: [rule(1), rule(2)], match: pick(['all', 'any'] as const) }))
			let shown: string[] = []
			const stop = $effect.root(() => {
				$effect(() => void (shown = runQuery(s, v).rows))
			})
			flushSync()
			for (let k = 0; k < 12; k++) {
				pick([
					() => { v.search = 'ann'.slice(0, (v.search.length + 1) % 4) },
					() => { v.search = 'ann'.slice(0, (v.search.length + 1) % 4) },
					() => { v.sorts = v.sorts.map((x) => ({ ...x, dir: x.dir === 'asc' ? 'desc' : 'asc' })) },
					() => { v.sorts = [{ field: pick(Object.keys(VALUES)), dir: 'asc' }] },
					() => { v.filters = [rule(1), rule(2)] },
				])()
				flushSync()
				for (let w = 0; w < 3; w++) {
					const field = pick(Object.keys(VALUES))
					s.write([{ row: pick(s.rows), field, value: value(field) }])
					flushSync()
					expect(shown.join(), `${round}/${k} ${field}`).toBe(plainly(s, v).rows.join())
				}
			}
			stop()
		}
	})

	it('goes on waking for a column that an edit in between had no need to look at', () => {
		const fields: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }, { id: 'n', name: 'N', type: 'number' }, { id: 'on', name: 'On', type: 'number' }]
		const values = [{ name: 'bob', n: 5, on: 1 }, { name: 'bob', n: 1, on: 0 }, { name: 'bob', n: 9, on: 0 }]
		const showing = (view: Partial<ViewConfig>, steps: (s: MemorySource, v: ViewConfig) => (() => void)[]) => {
			const s = new MemorySource(structuredClone(fields), values.map((v, i) => ({ id: `r${i}`, values: { ...v } })), { raw: true })
			const v = $state(makeView(s.fields, view))
			const shown: string[] = []
			const stop = $effect.root(() => {
				$effect(() => void shown.push(runQuery(s, v).rows.join(' ')))
			})
			flushSync()
			for (const step of steps(s, v)) {
				step()
				flushSync()
			}
			stop()
			return shown
		}
		const write = (s: MemorySource, row: string, field: string, value: Value) => (): void => { s.write([{ row, field, value }]) }
		// A longer search (in no number) goes by the shorter one's rows; then one the first rule leaves out is renamed.
		const filters: FilterItem[] = [{ id: '1', field: 'n', op: '>', value: 2 }, { id: '2', field: 'on', op: '>', value: 0 }]
		expect(showing({ filters }, (s, v) => [(): void => { v.search = 'b' }, (): void => { v.search = 'bo' }, write(s, 'r1', 'name', 'bobby'), write(s, 'r0', 'on', 0)]).at(-1)).toBe('')
		// One row needs no sorting, two do; then one that doesn't show is changed.
		const sorted = showing({ sorts: [{ field: 'n', dir: 'asc' }], filters: [filters[1]] }, (s) => [write(s, 'r1', 'on', 1), write(s, 'r2', 'on', -1), write(s, 'r1', 'n', 7)])
		expect([sorted[0], sorted[1], sorted.at(-1)]).toEqual(['r0', 'r1 r0', 'r0 r1'])
	})

	it("costs one edit one row's tests, however many rows there are", () => {
		const calls = (n: number) => {
			const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: n }, (_, i) => ({ id: `r${i}`, values: { name: `Name ${(i * 7919) % n}`, n: i % 100, kind: 'a' } })), { raw: true })
			const v = makeView(s.fields, { sorts: [{ field: 'name', dir: 'asc' }], filters: [{ id: 'f', field: 'n', op: '<', value: 90 }], search: 'name' })
			const before = runQuery(s, v).rows
			const number = TYPES.number.ops.find((o) => o.id === '<')!
			const spies = [vi.spyOn(TYPES.text, 'compare'), vi.spyOn(TYPES.text, 'format'), vi.spyOn(number, 'test')]
			s.write([{ row: 'r5', field: 'name', value: 'Name 12x' }])
			const after = runQuery(s, v).rows
			// A value the sort doesn't read: the same list.
			s.write([{ row: 'r5', field: 'tags', value: ['x'] }])
			expect(runQuery(s, v).rows).toBe(after)
			expect(after).not.toBe(before)
			const n0 = spies.map((x) => x.mock.calls.length)
			vi.restoreAllMocks()
			return n0
		}
		const few = calls(500)
		const many = calls(20_000)
		// A place among 40 times the rows takes a few more looks, not 40 times as many.
		expect(many[0]).toBeLessThan(few[0] + 10)
		expect(many[0]).toBeLessThan(30)
		expect(many.slice(1)).toEqual(few.slice(1))
	})

	it('keeps a row whose value says its group twice in its place there', () => {
		const tags = () => ({ tags: pick<Value>([['x'], ['x', 'x'], ['y', 'x', 'y'], ['y']]) })
		const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, values: tags() })))
		const v = makeView(s.fields, { group: { field: 'tags', collapsed: [] } })
		for (let k = 0; k < 60; k++) {
			if (rnd(2)) s.moveRows([pick(s.rows)], rnd(12))
			else s.write([{ row: pick(s.rows), field: 'tags', value: tags().tags }])
			expect(runQuery(s, v).groups, `${k}`).toEqual(runQuery(new MemorySource(structuredClone(FIELDS), [...s.data]), v).groups)
		}
	})

	it('makes only the groups an edit touches again', () => {
		const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 300 }, (_, i) => ({ id: `r${i}`, values: { name: `Name ${i}`, kind: 'abc'[i % 3], n: i } })), { raw: true })
		const v = makeView(s.fields, { group: { field: 'kind', collapsed: [] } })
		const lists = () => new Map(runQuery(s, v).groups!.map((g) => [g.key, g.rows]))
		const before = lists()
		s.write([{ row: 'r4', field: 'kind', value: 'a' }])
		const after = lists()
		expect(after.get('c')).toBe(before.get('c'))
		expect([before.get('a')!.length, before.get('b')!.length]).toEqual([100, 100])
		expect([after.get('a')!.length, after.get('b')!.length]).toEqual([101, 99])
		expect(after.get('a')!.slice(0, 4)).toEqual(['r0', 'r3', 'r4', 'r6'])
		// A value the groups don't read: every group as it was.
		s.write([{ row: 'r4', field: 'n', value: 7 }])
		for (const [key, rows] of lists()) expect(rows).toBe(after.get(key))
	})

	it('orders groups the property can’t by where they first show, after an edit too', () => {
		const s = new MemorySource(structuredClone(FIELDS), ['gone', 'lost', 'gone', 'a', 'lost'].map((kind, i) => ({ id: `r${i}`, values: { kind } })), { raw: true })
		const v = makeView(s.fields, { group: { field: 'kind', collapsed: [], hideEmpty: true } })
		const keys = () => runQuery(s, v).groups!.map((g) => g.key)
		expect(keys()).toEqual(['gone', 'lost', 'a'])
		s.write([{ row: 'r0', field: 'kind', value: 'a' }])
		expect(keys()).toEqual(['lost', 'gone', 'a'])
		s.moveRows(['r2'], 0)
		expect(keys()).toEqual(['gone', 'lost', 'a'])
	})

	it('adds decimals up in the rows’ order, which their rounding depends on', () => {
		const s = new MemorySource(structuredClone(FIELDS), [0.1, 1e16, 0.7, -1e16, 0.2, 0.1].map((n, i) => ({ id: `r${i}`, values: { n } })), { raw: true })
		for (const dir of ['asc', 'desc'] as const) {
			const rows = runQuery(s, makeView(s.fields, { sorts: [{ field: 'n', dir }] })).rows
			expect(summaryValue(s, rows, s.fields[1], 'sum')).toBe(rows.reduce((a, r) => a + (s.cell(r, 'n').value as number), 0))
		}
		expect(summaryValue(s, s.rows, s.fields[1], 'sum')).toBe([0.1, 1e16, 0.7, -1e16, 0.2, 0.1].reduce((a, b) => a + b, 0))
	})

	it('counts a column once for its calculations, and again only when it changed', () => {
		const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 300 }, (_, i) => ({ id: `r${i}`, values: { name: `Name ${i}`, n: i / 10 } })), { raw: true })
		const rows = runQuery(s, makeView(s.fields, {})).rows
		const read = vi.spyOn(s, 'cell')
		const all = () => ['sum', 'avg', 'min', 'max', 'unique'].map((k) => summarize(s, rows, s.fields[1], k))
		expect(all()).toEqual(['4,485', '14.95', '0', '29.9', '300'])
		s.write([{ row: 'r0', field: 'n', value: 100 }])
		expect(all()).toEqual(['4,585', '15.28', '0.1', '100', '300'])
		expect(read).not.toHaveBeenCalled()
	})

	it('keeps only so many arrangements', () => {
		const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 2000 }, (_, i) => ({ id: `r${i}`, values: { name: `Name ${i}`, n: i } })), { raw: true })
		const shown = (limit: number) => runQuery(s, makeView(s.fields, { sorts: [{ field: 'n', dir: 'desc' }], filters: [{ id: 'f', field: 'n', op: '≥', value: limit }] })).rows
		const first = shown(1)
		expect(shown(1)).toBe(first)
		for (let k = 2; k < 30; k++) shown(k)
		expect(shown(1)).not.toBe(first)
		expect(shown(1)).toEqual(first)
	})
})
