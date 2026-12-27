// Sub-items nested by the rows' places and kept from one ask to the next (./nest) are what nesting
// them by their ids from the start gives (nestResult), whatever was written, opened or asked in between.
import { describe, expect, it } from 'vitest'
import { MemorySource } from '../sources/memory.svelte'
import { allRows, makeView, placeOf, runQuery, visibleRows, type DataSource, type Field, type FilterItem, type QueryResult, type SubitemDisplay, type ViewConfig } from '.'

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'up', name: 'Parent', type: 'text' },
	{ id: 'n', name: 'N', type: 'number' },
	{ id: 'state', name: 'State', type: 'choice', options: ['a', 'b', 'c'].map((id) => ({ id, label: id })) },
	{ id: 'tags', name: 'Tags', type: 'multi', options: ['x', 'y'].map((id) => ({ id, label: id })) },
]
/** The same rows from a source that says nothing of how they change: nested by nestResult. */
const plain = (s: MemorySource): DataSource => ({ fields: s.fields, rows: [...s.rows], cell: (r: string, f: string) => s.cell(r, f) }) as unknown as DataSource
const says = (r: QueryResult) => JSON.parse(JSON.stringify(r, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)))

function random(seed: number) {
	return (n: number) => Math.floor(((seed = (seed * 48271) % 2147483647) / 2147483647) * n)
}

describe('sub-items nested by place', () => {
	for (let seed = 1; seed <= 24; seed++)
		it(`are what nesting them from the start gives (${seed})`, () => {
			const rnd = random(seed * 7919)
			const pick = <T,>(...x: T[]) => x[rnd(x.length)]
			const count = 3 + rnd(40)
			const id = (i: number) => (i % 9 === 4 ? `k:r${i}` : `r${i}`)
			// A parent there is, one that's gone, itself, a loop, a reference to it, a list, nothing.
			const up = () => (rnd(3) ? pick(null, id(rnd(count)), id(rnd(4))) : pick<unknown>(`k:${id(rnd(count))}`, `k:r${rnd(count)}`, [id(rnd(count)), id(rnd(count))], [], '', 'gone', 7))
			const values = () => ({ name: `N${rnd(20)}`, up: up() as never, n: rnd(6), state: pick<string | null>('a', 'b', 'c', null), tags: pick(['x'], ['x', 'y'], []) })
			const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: count }, (_, i) => ({ id: id(i), values: values() })))
			const open = new Set<string>()
			const filter = (): FilterItem[] => [{ id: 'f', field: 'n', op: '>', value: rnd(5) }]
			let view: ViewConfig = makeView(s.fields, { kind: pick('list', 'table', 'board'), subitems: { field: 'up' }, ...(rnd(2) ? { group: { field: pick('state', 'tags'), collapsed: [] } } : {}) })
			for (let k = 0; k < 80; k++) {
				const any = () => s.rows[rnd(s.rows.length)] ?? 'none'
				const steps: (() => unknown)[] = [
					() => (open.delete(any()) ? null : open.add(any())),
					() => open.add(any()),
					() => (rnd(4) ? open.clear() : s.rows.forEach((r) => open.add(r))),
					() => s.write([{ row: any(), field: 'up', value: up() as never }]),
					() => s.write([{ row: any(), field: pick('n', 'name', 'state', 'tags'), value: values()[pick('n', 'name', 'state', 'tags')] as never }]),
					() => s.removeRows([any(), any()]),
					() => s.addRow(rnd(s.rows.length + 1)),
					() => s.put([{ id: pick(id(rnd(count + 5)), `k:r${rnd(count)}`), values: values() }]),
					() => s.moveRows([any(), any()], rnd(s.rows.length + 1)),
					() => s.undo(),
					() => s.redo(),
					() => (view = { ...view, sorts: rnd(3) ? [{ field: pick('n', 'name'), dir: pick('asc', 'desc') }] : [] }),
					() => (view = { ...view, filters: rnd(3) ? filter() : [], search: pick('', '', 'n1') }),
					() => (view = { ...view, scope: rnd(2) ? [{ id: 's', field: 'n', op: '<', value: 1 + rnd(6) }] : undefined, hiddenRows: rnd(2) ? [any()] : [] }),
					() => (view = { ...view, group: rnd(3) ? { field: pick('state', 'tags'), collapsed: pick([], ['a']), hideEmpty: !rnd(2) } : null, subgroup: rnd(3) ? undefined : { field: 'n', collapsed: [] } }),
					() => (view = { ...view, hiddenRows: rnd(4) ? [...view.hiddenRows, any()] : [], showHidden: !rnd(4) }),
					() => (view = { ...view, kind: pick('list', 'table', 'board', 'gallery') }),
					() => (view = { ...view, loadLimit: pick(undefined, 3) }),
					() => (view = { ...view, subitems: { field: 'up', display: pick<SubitemDisplay | undefined>(undefined, undefined, 'hidden', 'flattened'), onCards: pick<SubitemDisplay | undefined>(undefined, 'nested', 'hidden') } }),
				]
				// Mostly the rows change, not the view.
				const step = steps[rnd(4) ? rnd(11) : 11 + rnd(steps.length - 11)]
				step()
				const opts = { open: (r: string) => open.has(r) }
				const got = runQuery(s, view, opts)
				const from = runQuery(plain(s), view, opts)
				expect(says(got), `step ${k} ${step}`).toEqual(says(from))
				expect(visibleRows(got)).toEqual(visibleRows(from))
				// Each row's place in a list, noted as it was nested.
				for (const list of [visibleRows(got), ...(got.groups ?? []).flatMap((g) => [g.rows, allRows(g)]), ...(got.groups ? [] : [allRows(got)])]) {
					const at = placeOf(list)
					expect(list.map(at), `places, step ${k} ${step}`).toEqual(list.map((r) => list.indexOf(r)))
				}
			}
		})

	it("keeps each row's depth, the counts and every list that says the same", () => {
		const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 60 }, (_, i) => ({ id: `r${i}`, values: { name: `N${i}`, n: i, up: i % 4 ? `r${i - (i % 4)}` : null } })))
		const view = makeView(s.fields, { kind: 'list', sorts: [{ field: 'n', dir: 'asc' }], subitems: { field: 'up' } })
		const open = new Set<string>()
		const ask = () => runQuery(s, view, { open: (r) => open.has(r) })
		const was = ask()
		expect(ask().rows).toBe(was.rows)
		open.add('r4')
		const now = ask()
		expect(now.rows).toEqual(was.rows.toSpliced(2, 0, 'r5', 'r6', 'r7'))
		expect([now.depth === was.depth, now.subitems === was.subitems, now.dim === was.dim, now.all === was.all]).toEqual([true, true, true, true])
		s.write([{ row: 'r9', field: 'n', value: 10.5 }])
		const moved = ask()
		expect([moved.depth === was.depth, moved.subitems === was.subitems, moved.rows === now.rows]).toEqual([true, true, true])
		expect(moved.all).toEqual(now.all!.with(9, 'r10').with(10, 'r9'))
	})

	it("counts a parent's sub-items again as one the filter leaves out is hidden by hand", () => {
		const s = new MemorySource(structuredClone(FIELDS), ['p', 'a', 'b'].map((id, i) => ({ id, values: { n: i === 2 ? 0 : 1, up: i ? 'p' : null } })))
		const view = makeView(s.fields, { kind: 'list', filters: [{ id: 'f', field: 'n', op: '>', value: 0 }], subitems: { field: 'up' } })
		const count = (hiddenRows: string[]) => runQuery(s, { ...view, hiddenRows }, {}).subitems
		expect([count([]), count(['b']), count([])]).toEqual([{ p: { shown: 1, total: 2 } }, { p: { shown: 1, total: 1 } }, { p: { shown: 1, total: 2 } }])
	})
})
