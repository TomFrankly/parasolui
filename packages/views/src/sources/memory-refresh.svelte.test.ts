import { flushSync } from 'svelte'
import { describe, expect, it } from 'vitest'
import type { Field, SourceChange, Value } from '../core/model'
import { CalculatedSource } from './calculated.svelte'
import { MemorySource, type MemoryRow } from './memory.svelte'

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
	{ id: 'tags', name: 'Tags', type: 'multi', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] },
	{ id: 'sum', name: 'Sum', type: 'text', formula: '{Name}: {N}' },
]
const row = (i: number, n = i): MemoryRow => ({ id: `r${i}`, values: { name: `Row ${i}`, n, tags: ['a'] } })
const copy = (rows: MemoryRow[]) => rows.map((r) => ({ id: r.id, values: structuredClone($state.snapshot(r.values)) as Record<string, Value> }))
const listen = (source: MemorySource) => {
	const told: SourceChange[] = []
	source.subscribe((c) => told.push(c))
	return told
}

describe('MemorySource refresh', () => {
	it.each([true, false])('ends as load does, names what differs and draws only that (raw %s)', (raw) => {
		let seed = 3
		const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)
		const source = new MemorySource(structuredClone(FIELDS), Array.from({ length: 30 }, (_, i) => row(i)), { raw })
		const told = listen(source)
		const drawn = new Map<string, string>()
		let draws: string[] = []
		const stop = $effect.root(() => {
			$effect(() => void drawn.set('rows', source.rows.join()))
			for (let i = 0; i < 40; i++)
				for (const f of FIELDS) {
					$effect(() => {
						drawn.set(`r${i} ${f.id}`, JSON.stringify(source.cell(`r${i}`, f.id).value))
						draws.push(`r${i}`)
					})
				}
		})
		flushSync()
		for (let step = 0; step < 70; step++) {
			const was = copy(source.data)
			const held = new Map(source.data.map((r) => [r.id, r]))
			let next = copy(source.data)
			for (let k = rnd(4); k > 0; k--) {
				const at = rnd(next.length)
				const kind = rnd(7)
				if (kind === 0) next.splice(at, 1)
				else if (kind === 1 || kind === 2) {
					const i = rnd(40)
					if (!next.some((r) => r.id === `r${i}`)) next.splice(kind === 1 ? at : next.length, 0, row(i, step))
				} else if (kind === 3) next.unshift(...next.splice(at, 1))
				else if (kind === 4) delete next[at].values.n
				else if (kind === 5) next[at].values = Object.fromEntries(Object.entries({ ...next[at].values, tags: rnd(2) ? ['a', 'b'] : ['b'] }).reverse())
				else next[at].values.n = step
			}
			if (next.length < 5) next = Array.from({ length: 30 }, (_, i) => row(i))
			told.length = 0
			draws = []
			const undo = source.past.length
			source.refresh(next)
			flushSync()
			const plain = new MemorySource(structuredClone(FIELDS), next)
			expect(source.rows).toEqual(plain.rows)
			expect(copy(source.data)).toEqual(copy(plain.data))
			for (const f of FIELDS) expect(source.column(f.id)).toEqual(plain.column(f.id))
			expect(drawn.get('rows')).toBe(plain.rows.join())
			for (const id of plain.rows) for (const f of FIELDS) expect(drawn.get(`${id} ${f.id}`)).toBe(JSON.stringify(plain.cell(id, f.id).value))

			const old = new Map(was.map((r) => [r.id, JSON.stringify(Object.entries(r.values).sort())]))
			const changed = next.filter((r) => old.has(r.id) && old.get(r.id) !== JSON.stringify(Object.entries(r.values).sort())).map((r) => r.id)
			const came = next.filter((r) => !old.has(r.id)).map((r) => r.id)
			const gone = was.filter((r) => !next.some((x) => x.id === r.id)).map((r) => r.id)
			const kept = (rows: MemoryRow[]) => rows.map((r) => r.id).filter((id) => old.has(id) && !gone.includes(id)).join()
			const moved = kept(was) !== kept(next)
			if (!changed.length && !came.length && !gone.length && !moved) {
				expect(told).toEqual([])
				expect(source.past.length).toBe(undo)
			} else {
				expect(told).toHaveLength(1)
				expect(told[0].outside).toBe(true)
				expect(told[0].order ?? false).toBe(moved)
				for (const [kind, ids] of [['update', changed], ['add', came], ['remove', gone]] as const) expect(told[0].changes!.filter((c) => c.kind === kind).map((c) => c.row).sort()).toEqual([...ids].sort())
			}
			if (raw) for (const r of source.data) if (held.has(r.id) && !changed.includes(r.id)) expect(r).toBe(held.get(r.id))
			if (raw) for (const id of draws) expect([...changed, ...came, ...gone]).toContain(id)
		}
		stop()
	})

	it('keeps the undo steps when nothing differs or rows are only added at the end', () => {
		const source = new MemorySource(structuredClone(FIELDS), [row(0), row(1)])
		source.write([{ row: 'r0', field: 'n', value: 5 }], 'Edit')
		const told = listen(source)
		source.refresh(copy(source.data), structuredClone(FIELDS))
		expect(told).toEqual([])
		source.refresh([...copy(source.data), row(2)])
		expect(told.map((c) => c.changes)).toEqual([[{ row: 'r2', kind: 'add', fields: ['name', 'n', 'tags'] }]])
		source.undo()
		expect(source.column('n')).toEqual([0, 1, 2])
		source.refresh([row(0, 9), row(1), row(2)])
		expect([source.canUndo, source.canRedo]).toEqual([false, false])
	})

	it('takes new properties, and rows that share an id, as load does', () => {
		const source = new MemorySource(structuredClone(FIELDS), [row(0), row(1)])
		const told = listen(source)
		const fields = structuredClone(FIELDS)
		fields[1].name = 'Count'
		source.refresh(copy(source.data), fields)
		expect(source.fields[1].name).toBe('Count')
		expect(told.at(-1)).toMatchObject({ outside: true, fields: true })
		source.refresh([row(0), row(0, 4), row(1)])
		expect(source.rows).toEqual(['r0', 'r0', 'r1'])
		source.refresh([row(1), row(0, 3)])
		expect([source.rows, source.column('n')]).toEqual([['r1', 'r0'], [1, 3]])
	})

	it('clears undo unless it only adds rows at the end: an undo never puts back what was there before', () => {
		const changes: Record<string, [MemoryRow[], boolean]> = {
			'nothing': [[row(0), row(1), row(2)], true],
			'a row more at the end': [[row(0), row(1), row(2), row(3)], true],
			'a row more in between': [[row(0), row(3), row(1), row(2)], false],
			'a row less': [[row(0), row(2)], false],
			'another order': [[row(2), row(1), row(0)], false],
			'another value': [[row(0), row(1), row(2, 7)], false],
			'a row more at the end and another value': [[row(0), row(1), row(2, 7), row(3)], false],
		}
		for (const [what, [next, keeps]] of Object.entries(changes)) {
			const source = new MemorySource(structuredClone(FIELDS), [row(0), row(1), row(2)])
			source.write([{ row: 'r0', field: 'n', value: 9 }])
			const given = next.map((r) => (r.id === 'r0' ? row(0, 9) : r))
			source.refresh(given)
			const rows = source.rows
			expect(source.canUndo, what).toBe(keeps)
			source.undo()
			expect(source.rows, what).toEqual(rows)
			expect(source.column('n'), what).toEqual(given.map((r) => (r.id === 'r0' && keeps ? 0 : r.values.n)))
		}
	})

	it('sees what a step under way has written, and lets go of a gone row’s page', () => {
		const source = new MemorySource(structuredClone(FIELDS), [row(0), row(1)])
		source.setBody('r1', { page: 1 })
		source.transact('Both', () => {
			source.write([{ row: 'r0', field: 'n', value: 5 }])
			source.refresh([row(0)])
		})
		expect([source.rows, source.column('n'), source.body('r1')]).toEqual([['r0'], [0], null])
	})

	it('hands a table of calculated values its rows, its properties read-only', () => {
		const source = new CalculatedSource(structuredClone(FIELDS), [row(0), row(1)])
		const told = listen(source)
		source.refresh([row(0), row(1)], structuredClone(FIELDS))
		expect(told).toEqual([])
		source.refresh([row(0), row(1, 7)], structuredClone(FIELDS))
		expect(told.map((c) => c.changes)).toEqual([[{ row: 'r1', kind: 'update', fields: ['n'] }]])
		source.refresh([row(0)], [...structuredClone(FIELDS), { id: 'more', name: 'More', type: 'number' }])
		expect(source.fields.every((f) => f.readOnly)).toBe(true)
	})
})
