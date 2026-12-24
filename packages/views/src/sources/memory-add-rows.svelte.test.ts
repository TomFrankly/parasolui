import { describe, expect, it } from 'vitest'
import { importCSV } from '../core/commands'
import type { DataSource, SourceChange } from '../core/model'
import { MemorySource } from './memory.svelte'

describe('MemorySource addRows', () => {
	it('adds what as many addRow calls in a step do, with one event and one undo step', () => {
		for (const raw of [true, false])
			for (const at of [undefined, 0, 2, 5, 99]) {
				const make = () => new MemorySource([{ id: 'name', name: 'Name', type: 'text', primary: true }, { id: 'id', name: 'ID', type: 'number', auto: 'id' }], Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, values: { name: `R${i}` } })), { raw })
				const [one, all] = [make(), make()]
				one.transact('', () => {
					for (let k = 0; k < 3; k++) one.addRow(at === undefined ? undefined : at + k)
				})
				const told: SourceChange[] = []
				all.subscribe((c) => told.push(c))
				const ids = all.addRows(3, at)
				const shape = (s: MemorySource) => s.data.map((r) => [/^r\d/.test(r.id) ? r.id : 'new', { ...r.values }])
				expect(shape(all)).toEqual(shape(one))
				expect(all.rows.filter((id) => !/^r\d/.test(id))).toEqual(ids)
				expect(told.map((c) => c.changes?.map((x) => [x.row, x.kind]))).toEqual([ids.map((id) => [id, 'add'])])
				expect(all.lastLabel).toBe('Add 3 rows')
				all.undo()
				expect(all.rows).toEqual(['r0', 'r1', 'r2', 'r3', 'r4'])
				expect(all.addRows(0)).toEqual([])
				expect(all.canUndo).toBe(false)
			}
	})

	it('is asked for once by a paste and an import, and by an app’s own `addRow` otherwise', () => {
		const calls: unknown[] = []
		class Counted extends MemorySource {
			override addRow(at?: number) {
				calls.push(['addRow', at])
				return super.addRow(at)
			}
			override addRows(count: number, at?: number) {
				calls.push(['addRows', count, at])
				return super.addRows(count, at)
			}
		}
		const s = new Counted([{ id: 'name', name: 'Name', type: 'text', primary: true }], [{ id: 'r0', values: { name: 'R0' } }])
		expect(importCSV(s, 'Name\nOne\nTwo\n').rows).toBe(2)
		expect(calls).toEqual([['addRows', 2, undefined], ['addRow', undefined], ['addRow', undefined]])
		expect(s.column('name')).toEqual(['R0', 'One', 'Two'])
		s.undo()
		expect(s.rows).toEqual(['r0'])
		calls.length = 0
		;(s as DataSource).addRows = undefined
		importCSV(s, 'Name\nOne\nTwo\n')
		expect(calls).toEqual([['addRow', undefined], ['addRow', undefined]])
	})
})
