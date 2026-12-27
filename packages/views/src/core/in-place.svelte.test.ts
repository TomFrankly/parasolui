/**
 * What an app may change in place, with nothing told: lists it was handed, a property's settings, and
 * its rows, plain or its own Svelte state. What's kept between one answer and the next (./kept, ./columns,
 * ./nest) has to come out as a source made afresh from the same rows says it, after random steps.
 */
import { flushSync } from 'svelte'
import { describe, expect, it } from 'vitest'
import { MemorySource, type MemoryRow } from '../sources/memory.svelte'
import { ViewModel } from '../view-model.svelte'
import { positionsOf } from './columns'
import { runQuery } from './query'
import { summaryValue } from './summary'
import { makeView, type ViewConfig } from './view'
import { isState } from './is-state.svelte'
import { setRefResolver, type RefResolver } from './refs'
import type { DataSource, Field, Value } from './model'

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
	{ id: 'kind', name: 'Kind', type: 'choice', options: ['a', 'b', 'c'].map((id) => ({ id, label: `Kind ${id}` })) },
	{ id: 'tags', name: 'Tags', type: 'multi', options: ['x', 'y', 'z'].map((id) => ({ id, label: `Tag ${id}` })) },
	{ id: 'up', name: 'Parent', type: 'ref', refKinds: ['row'] },
	{ id: 'both', name: 'Both', type: 'text', formula: '{Kind}, {N}' },
]
let seed = 0
const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)
const pick = <T>(of: readonly T[]): T => of[rnd(of.length)]
const values = (): MemoryRow['values'] => ({ name: `R${rnd(40)}`, n: rnd(30), kind: pick(['a', 'b', 'c', null]), tags: ['x', 'y', 'z'].filter(() => rnd(2)), up: rnd(3) ? null : `r${rnd(30)}` })
const views = (): ViewConfig[] => [
	{},
	{ sorts: [{ field: 'n', dir: 'desc' }, { field: 'name', dir: 'asc' }] },
	{ sorts: [{ field: 'both', dir: 'asc' }], filters: [{ id: 'f', field: 'n', op: '>', value: 5 }] },
	{ group: { field: 'kind', collapsed: [] }, sorts: [{ field: 'name', dir: 'asc' }] },
	{ group: { field: 'tags', collapsed: ['x'] }, subgroup: { field: 'kind', collapsed: [] } },
	{ search: '1' },
	{ sorts: [{ field: 'n', dir: 'asc' }], subitems: { field: 'up', open: ['r1', 'r2', 'r3', 'r4'] } },
].map((v) => makeView(FIELDS, v as Partial<ViewConfig>))

const plain = (r: MemoryRow): MemoryRow => JSON.parse(JSON.stringify(r)) as MemoryRow
const afresh = (s: MemorySource) => new MemorySource(JSON.parse(JSON.stringify(s.fields)) as Field[], s.data.map(plain))
const SUMS: [string, string][] = [['n', 'sum'], ['both', 'unique'], ['kind', 'filled'], ['tags', 'unique']]
const says = (s: MemorySource, views: ViewConfig[]) => ({
	rows: [...s.rows],
	columns: s.fields.map((f) => [...s.column(f.id)]),
	sums: SUMS.map(([f, of]) => summaryValue(s, s.rows, s.fields.find((x) => x.id === f)!, of)),
	views: views.map((v) => JSON.parse(JSON.stringify(runQuery(s, v))) as unknown),
	cells: s.rows.slice(0, 5).map((id) => s.fields.map((f) => s.cell(id, f.id).value)),
})
/** One thing done through the source, which wakes and tells what a person's edit would. */
const step = (s: MemorySource) => {
	const row = () => pick(s.data).id
	return pick([
		() => ((field) => s.write([{ row: row(), field, value: values()[field] ?? null }]))(pick(['name', 'kind', 'tags', 'up'])),
		() => s.write([{ row: row(), field: 'n', value: rnd(30) }]),
		() => s.write([{ row: row(), field: 'kind', value: pick(['a', 'b', 'c']) }]),
		() => void s.addRow(rnd(s.data.length)),
		() => s.data.length > 20 && s.removeRows([row()]),
		() => s.moveRows([row()], rnd(s.data.length)),
		() => s.undo(),
	])()
}

describe('what an app changes in place', () => {
	it('a list it was handed is its own: the source’s and the view’s next ones are right', () => {
		seed = 71
		for (let round = 0; round < 2; round++) {
			const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, values: values() })))
			const all = views()
			for (let k = 0; k < 20; k++) {
				const v = pick(all)
				const r = runQuery(s, v)
				const lists = [s.rows, r.rows, ...(r.groups ?? []).flatMap((g) => [g.rows, g.all ?? []]), ...(r.subgroups ?? []).flatMap((g) => [g.rows, ...g.groups.map((x) => x.rows)])]
				const list = pick(lists)
				pick([() => list.sort(), () => list.reverse(), () => list.pop(), () => list.push('gone'), () => list.splice(rnd(5), 2)])()
				// The row an edit names is the one written, wherever the app's list has it now.
				const { id, values: was } = pick(s.data)
				s.write([{ row: id, field: 'n', value: Number(was.n ?? 0) + 1 }])
				expect(s.data.find((x) => x.id === id)!.values.n).toBe(Number(was.n ?? 0) + 1)
				// The source's own list stays the app's until the rows are others.
				if (list === lists[0]) s.moveRows([s.data[0].id], s.data.length)
				else if (rnd(2)) step(s)
				expect(says(s, all), `${round}.${k}`).toEqual(says(afresh(s), all))
			}
		}
	})

	it('rows selected in one go stay the ones selected, however the list they came from is changed since', () => {
		seed = 74
		for (let round = 0; round < 12; round++) {
			const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 40 }, (_, i) => ({ id: `r${i}`, values: values() })))
			const view = $state(makeView(FIELDS, { sorts: [{ field: 'n', dir: 'asc' }] }))
			const vm = new ViewModel(s, view)
			const order = [...vm.rows]
			const [a, b] = [rnd(40), rnd(40)].sort((x, y) => x - y)
			vm.sel.pickRow(order[a])
			vm.sel.pickRow(order[b], 'extend')
			let want = order.slice(a, b + 1)
			for (let k = 0; k < 6; k++) {
				const list = vm.rows
				pick([() => list.sort(), () => list.reverse(), () => list.splice(rnd(20), 3), () => {}])()
				const one = pick(order)
				if (rnd(2)) {
					vm.sel.pickRow(one, 'toggle')
					want = want.includes(one) ? want.filter((id) => id !== one) : [...want, one]
				}
				expect(order.filter((id) => vm.sel.isRow(id))).toEqual(order.filter((id) => want.includes(id)))
				if (rnd(2) && s.data.length > 20) s.removeRows([pick(s.data).id])
				view.sorts = [{ field: 'n', dir: pick(['asc', 'desc'] as const) }]
				flushSync()
				vm.sel.prune()
				const there = new Set(s.data.map((r) => r.id))
				want = want.filter((id) => there.has(id))
				expect([...vm.sel.rows].sort(), `${round}.${k}`).toEqual([...want].sort())
				expect(vm.sel.among(vm.rows)).toEqual(vm.rows.filter((id) => want.includes(id)))
			}
		}
	})

	it('a property’s settings changed in place show in what reads them, once the rows are others', () => {
		seed = 72
		for (let round = 0; round < 2; round++) {
			const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, values: values() })))
			const all = views()
			for (let k = 0; k < 12; k++) {
				if (rnd(2)) says(s, [pick(all)])
				pick([
					() => (pick(s.fields[2].options!).label = `Kind ${rnd(100)}`),
					() => (s.fields[1].decimals = rnd(4)),
					() => s.fields[2].options!.reverse(),
				])()
				s.write([{ row: pick(s.data).id, field: 'n', value: 100 + k }])
				if (rnd(2)) step(s)
				s.addRow(rnd(s.data.length))
				expect(says(s, all), `${round}.${k}`).toEqual(says(afresh(s), all))
			}
		}
	})

	it.each(['state', 'some of them state', 'plain'])('rows changed with nothing told (%s) show what they hold once the rows are others, and in a calculation at once', (kind) => {
		seed = 73
		const given = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, values: values() }))
		const list = $state(given)
		const s = new MemorySource(structuredClone(FIELDS), kind === 'state' ? list : list.map((r, i) => (kind === 'plain' || i % 3 ? plain(r) : r)))
		const all = views()
		for (let k = 0; k < 24; k++) {
			says(s, [pick(all)])
			const [a, b, other] = [...s.data].sort(() => rnd(2) - 0.5)
			for (const r of [a, b]) {
				pick([
					() => (r.values.n = rnd(30)),
					() => (r.values.kind = pick(['a', 'b', 'c'])),
					() => Array.isArray(r.values.tags) && r.values.tags.push('z'),
					() => delete r.values.name,
					() => (r.values.both = `typed ${k}`),
					() => delete r.values.both,
				])()
				expect(s.cell(r.id, 'n').value).toBe(r.values.n ?? null)
			}
			expect(says(s, []).sums, `${k}`).toEqual(says(afresh(s), []).sums)
			if (!rnd(3)) a.id = `i${k}`
			pick([() => s.addRow(rnd(s.data.length)), () => s.removeRows([other.id]), () => s.moveRows([other.id], s.data[0] === other ? s.data.length : 0)])()
			expect(says(s, all), `${k}`).toEqual(says(afresh(s), all))
		}
	})

	it('a column only a formula or a calculation has read says what the rows do when it is first asked for, in a step too', () => {
		const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 6 }, (_, i) => ({ id: `r${i}`, values: { n: i, kind: 'a' } })))
		void s.column('both')
		void summaryValue(s, s.rows, s.fields[2], 'filled')
		s.data[1].values.n = 50
		s.data[2].values.kind = 'b'
		expect([s.column('n')[1], s.column('kind')[2]]).toEqual([50, 'b'])
		s.data[3].values.n = 60
		s.transact('Several', () => {
			s.write([{ row: 'r0', field: 'n', value: 70 }])
			expect(s.column('n')).toEqual([70, 50, 2, 60, 4, 5])
		})
	})

	it('a column a view goes by, but looked at no row of, says what the rows do when it is first asked for', () => {
		const fields: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }, { id: 'n', name: 'N', type: 'number' }, { id: 'on', name: 'On', type: 'date' }]
		const rule = (field: string, op: string, value: Value) => ({ id: field, field, op, value })
		for (const [n, part] of [
			// One row needs no sorting; no row gets as far as the second rule; and both.
			[1, { sorts: [{ field: 'on', dir: 'asc' }, { field: 'n', dir: 'asc' }] }],
			[4, { filters: [rule('name', 'is', 'nobody'), rule('n', '>', 1), rule('on', 'filled', '')] }],
			[4, { filters: [rule('name', 'is', 'R1')], sorts: [{ field: 'on', dir: 'desc' }, { field: 'n', dir: 'asc' }] }],
		] as [number, Partial<ViewConfig>][]) {
			const s = new MemorySource(structuredClone(fields), Array.from({ length: n }, (_, i) => ({ id: `r${i}`, values: { name: `R${n > 1 ? i : 1}`, n: i, on: '2026-01-01' } })), { raw: true })
			const view = makeView(s.fields, { name: 'V', kind: 'table', ...part })
			for (let k = 0; k < 3; k++) {
				runQuery(s, view)
				s.write([{ row: 'r0', field: 'name', value: `R${k + 5}` }])
				runQuery(s, view)
			}
			Object.assign(s.data[n - 1].values, { n: 50, on: '2026-05-05' })
			expect([s.column('n').at(-1), s.column('on').at(-1)]).toEqual([50, '2026-05-05'])
		}
	})

	it('a list or a rich text changed in its row shows in what is first asked of the column after, and in every filter and grouping', () => {
		const note = (text: string): Value => ({ rich: [[{ text, bold: true }, { text: ' n' }]] }) as unknown as Value
		const rule = (field: string, op: string, value: Value): Partial<ViewConfig> => ({ filters: [{ id: 'f', field, op, value }] })
		const tested: Partial<ViewConfig>[] = [rule('tags', 'is', ['z']), rule('name', 'contains', 'zz'), { group: { field: 'tags', collapsed: [] } }]
		const kept: Partial<ViewConfig>[] = [{ sorts: [{ field: 'name', dir: 'desc' }] }, { sorts: [{ field: 'tags', dir: 'desc' }] }, { search: 'zz' }, { search: 'tag z' }]
		const by: ViewConfig['sorts'] = [{ field: 'n', dir: 'desc' }]
		for (const view of [...tested, ...kept]) {
			for (const at of [0, 1, 2]) for (const first of [false, true]) {
				const s = new MemorySource(FIELDS, [['x'], ['y'], ['x', 'y'], []].map((tags, i) => ({ id: `r${i}`, values: { name: note(`${i}`), n: i, tags } })), { raw: true })
				const ask = (more: Partial<ViewConfig> = {}, from = s) => {
					const r = runQuery(from, makeView(FIELDS, { ...view, ...more }))
					return r.groups?.map((g) => [g.key, g.rows]) ?? r.rows
				}
				const change = (z: string, now: string[]) => {
					const { name, tags } = s.data[at].values as unknown as { name: { rich: { text: string }[][] }; tags: string[] }
					name.rich[0][0].text = z
					tags.splice(0, 9, ...now)
				}
				const another = { sorts: view.sorts ?? by, hiddenRows: ['r3'] }
				ask()
				ask(another)
				// Other rows: the column is read for them, and nothing asks what it holds until a row's list has changed. Or a filter does, and a sort or a search is new to it.
				s.addRow(4)
				for (const f of FIELDS) s.column(f.id)
				if (first && kept.includes(view)) for (const f of ['tags', 'name']) runQuery(s, makeView(FIELDS, rule(f, 'filled', null)))
				change('zz', ['x', 'z'])
				expect(ask(), JSON.stringify([view, at, first])).toEqual(ask({}, afresh(s)))
				expect(ask(another), JSON.stringify([view, at, first, 'another'])).toEqual(ask(another, afresh(s)))
				if (!tested.includes(view)) continue
				change('0', ['y'])
				// Groups stay as they were while the same rows show.
				if (view.filters) expect(ask(), JSON.stringify([view, at, 'the same'])).toEqual(ask({}, afresh(s)))
				const fewer = { sorts: by, hiddenRows: ['r3', s.rows[4]] }
				expect(ask(fewer), JSON.stringify([view, at, 'again'])).toEqual(ask(fewer, afresh(s)))
			}
		}
	})

	it('a rich text in Svelte state shows what is typed into it under a filter, however long it is', () => {
		for (const lines of [1, 5, 60]) for (const more of [{}, { sorts: [{ field: 'n', dir: 'desc' as const }] }]) {
			const rows = $state([0, 1, 2, 3].map((n) => ({ id: `r${n}`, values: { n, name: { rich: Array.from({ length: lines }, (_, i) => [{ text: i ? 'line' : `${n}`, bold: true }]) } as unknown as Value } })))
			const s = new MemorySource(FIELDS, rows)
			const v = makeView(FIELDS, { filters: [{ id: 'f', field: 'name', op: 'contains', value: 'zz' }], ...more })
			const type = (at: number, text: string) => ((rows[at].values.name as unknown as { rich: { text: string }[][] }).rich[0][0].text = text)
			expect(runQuery(s, v).rows).toEqual([])
			type(1, 'zz')
			expect(runQuery(s, v).rows, `${lines}`).toEqual(['r1'])
			type(1, 'y')
			type(2, 'a zz')
			expect(runQuery(s, v).rows, `${lines}, again`).toEqual(['r2'])
		}
	})

	it('an app’s own source hides the rows it says to after it puts its list in another order', () => {
		const rows = Array.from({ length: 40 }, (_, i) => `r${i}`)
		const own: DataSource = { fields: FIELDS, rows, can: {}, cell: (row) => ({ value: row, origin: 'typed' }), write() {}, writeText() {} }
		const v = makeView(FIELDS, { hiddenRows: ['r3', 'r30'] })
		const left = () => rows.filter((id) => id !== 'r3' && id !== 'r30')
		expect(runQuery(own, v).rows).toEqual(left())
		// (Something asked where its rows are, as a selection does.)
		positionsOf(rows)
		for (const change of [() => rows.reverse(), () => rows.splice(2, 9), () => rows.sort()]) {
			change()
			expect(runQuery(own, v).rows).toEqual(left())
		}
	})

	it('a formula over a relation’s name, which can change with no row changing, is worked out when it is first asked for', () => {
		let name = 'Before'
		setRefResolver({ resolve: () => ({ name }) } as unknown as RefResolver)
		const fields: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }, { id: 'to', name: 'To', type: 'ref' }, { id: 'says', name: 'Says', type: 'text', formula: 'to {To}' }]
		const s = new MemorySource(fields, [{ id: 'r', values: { name: 'R', to: 'x' } }], { raw: true })
		runQuery(s, makeView(fields, { name: 'V', kind: 'table', filters: [{ id: 'a', field: 'name', op: 'is', value: 'nobody' }, { id: 'b', field: 'says', op: 'is', value: 'x' }] }))
		name = 'After'
		expect(s.column('says')).toEqual(['to After'])
		// Asked for, it stays till something here changes.
		name = 'Later'
		expect(s.column('says')).toEqual(['to After'])
		setRefResolver(null)
	})

	it('an option renamed in place leaves the groups as they are until a row changes, whatever was grouped in between', () => {
		const fields: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }, { id: 'kind', name: 'Kind', type: 'choice', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] }]
		const s = new MemorySource(fields, Array.from({ length: 6 }, (_, i) => ({ id: `r${i}`, values: { name: `R${9 - i}`, kind: 'ab'[i % 2] } })), { raw: true })
		const by = (dir: 'asc' | 'desc') => makeView(fields, { name: 'V', kind: 'table', sorts: [{ field: 'name', dir }], group: { field: 'kind', collapsed: [] } })
		const labels = (dir: 'asc' | 'desc') => runQuery(s, by(dir)).groups!.map((g) => g.label)
		expect([labels('asc'), labels('desc')]).toEqual([['A', 'B'], ['A', 'B']])
		const before = runQuery(s, by('asc')).groups!.map((g) => g.rows)
		labels('desc')
		s.fields[1].options![0].label = 'New'
		expect([labels('asc'), labels('desc')]).toEqual([['A', 'B'], ['A', 'B']])
		expect(runQuery(s, by('asc')).groups!.map((g) => g.rows)).toEqual(before)
		s.moveRows(['r5'], 0)
		expect([labels('asc'), labels('desc')]).toEqual([['New', 'B'], ['New', 'B']])
		// Told of it, they have the new name at once.
		s.updateField('kind', { options: [{ id: 'a', label: 'Newer' }, { id: 'b', label: 'B' }] })
		expect(labels('asc')).toEqual(['Newer', 'B'])
	})

	it('groups by a relation keep a page’s old name until a row changes, sorted by a caller or not', () => {
		let name = 'Before'
		setRefResolver({ resolve: () => ({ name }) } as unknown as RefResolver)
		const fields: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }, { id: 'to', name: 'To', type: 'ref' }]
		const s = new MemorySource(fields, [{ id: 'a', values: { name: 'A', to: 'x' } }, { id: 'b', values: { name: 'B', to: 'x' } }], { raw: true })
		const groups = () => runQuery(s, makeView(fields, { name: 'V', kind: 'table', group: { field: 'to', collapsed: [] } })).groups!.map((g) => ({ label: g.label, rows: g.rows }))
		expect(groups()).toEqual([{ label: 'Before', rows: ['a', 'b'] }])
		name = 'After'
		expect(groups()[0].label).toBe('Before')
		s.moveRows(['b'], 0)
		const now = groups()
		expect(now).toEqual([{ label: 'After', rows: ['b', 'a'] }])
		now[0].rows.reverse()
		expect(groups()).toEqual([{ label: 'After', rows: ['b', 'a'] }])
		setRefResolver(null)
	})

	it('knows Svelte state from a plain object', () => {
		const list = $state([{ id: 'a', values: { tags: ['x'] } }])
		expect([list, list[0], list[0].values, list[0].values.tags].map(isState)).toEqual([true, true, true, true])
		expect([[], {}, null, undefined, 'a', 1, new Date(), $state.snapshot(list)].map(isState)).toEqual(Array(8).fill(false))
	})
})
