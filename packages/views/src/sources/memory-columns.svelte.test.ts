// A field's column is kept while rows are written, and brought up to date when it's next asked for:
// it always says what the cells do, and asking after a write reads only the rows written.
import { flushSync } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemorySource, type MemoryRow } from './memory.svelte'
import type { Field } from '../core/model'

let seed = 11
const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
	{ id: 'due', name: 'Due', type: 'date' },
	{ id: 'twice', name: 'Twice', type: 'number', formula: '{N}0' },
	{ id: 'label', name: 'Label', type: 'text', formula: '{Name}: {Twice}' },
	{ id: 'when', name: 'When', type: 'text', formula: 'by {Due}' },
]
/** Rows that say which fields were read from which. */
function counted(n: number) {
	const read: string[] = []
	const rows = Array.from({ length: n }, (_, i): MemoryRow => ({
		id: `r${i}`,
		values: new Proxy<MemoryRow['values']>({ name: `R${i}`, n: i, due: '2026-03-04' }, { get: (v, k) => (typeof k === 'string' && read.push(`r${i}.${k}`), Reflect.get(v, k)) }),
	}))
	return { rows, read }
}
afterEach(() => vi.useRealTimers())

describe('MemorySource columns', () => {
	it.each([true, false])('say what the cells do, whenever they’re asked for (raw %s)', (raw) => {
		for (let round = 0; round < 4; round++) {
			const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, values: { name: `R${i}`, n: i } })), { raw })
			for (let k = 0; k < 80; k++) {
				const any = () => s.rows[rnd(s.rows.length)]
				const kind = rnd(12)
				if (kind < 5) s.write([{ row: any(), field: ['name', 'n', 'label'][rnd(3)], value: kind ? k : null }])
				if (kind === 5) s.write([{ row: any(), field: 'label', revert: true }])
				if (kind === 6) s.addRow(rnd(s.rows.length + 1))
				if (kind === 7 && s.rows.length > 4) s.removeRows([any(), any()])
				if (kind === 8) s.moveRows([any()], rnd(s.rows.length))
				if (kind === 9) s.undo()
				if (kind === 10) s.redo()
				if (kind === 11) s.put({ id: `p${rnd(20)}`, values: { name: 'P', n: k } })
				for (const f of FIELDS) if (rnd(3) === 0) expect(s.column(f.id), `${f.id} at ${round}.${k}`).toEqual(s.rows.map((id) => s.cell(id, f.id).value))
			}
		}
	})

	it.each([true, false])('say what the cells do inside a step too, whether or not they were read before it (raw %s)', (raw) => {
		const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, values: { name: `R${i}`, n: i } })), { raw })
		const says = () => FIELDS.forEach((f) => expect(s.column(f.id), f.id).toEqual(s.rows.map((id) => s.cell(id, f.id).value)))
		for (let k = 0; k < 40; k++) {
			for (const f of FIELDS) if (rnd(2)) s.column(f.id)
			s.transact('Several', () => {
				s.write([{ row: s.rows[rnd(9)], field: 'n', value: k }, { row: s.rows[rnd(9)], field: 'name', value: `S${k}` }])
				if (rnd(2)) says()
				if (rnd(2)) s.moveRows([s.rows[rnd(9)]], rnd(20))
				if (rnd(2)) s.addRow(rnd(20))
				says()
			})
			says()
		}
	})

	it('read only the rows written since they were last asked for, and nothing when nobody asks', () => {
		const { rows, read } = counted(5000)
		const s = new MemorySource(FIELDS, rows)
		const before = { n: s.column('n'), name: s.column('name') }
		s.write([{ row: 'r1', field: 'n', value: -1 }])
		read.length = 0
		for (let k = 2; k < 40; k++) s.write([{ row: `r${k}`, field: 'n', value: -k }])
		// The row's own copy as it's written, and no other row.
		expect(new Set(read.map((x) => x.split('.')[0])).size).toBe(38)
		read.length = 0
		const now = s.column('n')
		expect(now.slice(0, 41)).toEqual([0, ...Array.from({ length: 39 }, (_, i) => -1 - i), 40])
		expect(read).toEqual([])
		expect(before.n[1]).toBe(1)
		expect(s.column('name')).toBe(before.name)
	})

	it('of a formula: only the written rows’, and the same list when it doesn’t read the field written', () => {
		const { rows, read } = counted(3000)
		const s = new MemorySource(FIELDS, rows)
		const [label, when] = [s.column('label'), s.column('when')]
		read.length = 0
		s.write([{ row: 'r7', field: 'n', value: 1 }])
		read.length = 0
		expect(s.column('label')[7]).toBe('R7: 10')
		expect(label[7]).toBe('R7: 70')
		expect(read.filter((x) => !x.startsWith('r7.'))).toEqual([])
		expect(s.column('when')).toBe(when)
	})

	it('of a formula an app’s runner works out: every row after any write, as it may read anything', () => {
		let rate = 2
		const s = new MemorySource(FIELDS, counted(20).rows, { formulas: { run: (_f, _fields, read) => ({ value: Number(read('n')) * rate }) } })
		expect(s.column('twice')[3]).toBe(6)
		rate = 3
		s.write([{ row: 'r1', field: 'name', value: 'x' }])
		expect(s.column('twice')[3]).toBe(9)
	})

	it('of a formula: every row again on a new day, once something is written', () => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date(2026, 2, 4, 12))
		const { rows, read } = counted(50)
		const s = new MemorySource(FIELDS, rows)
		void s.column('when')
		vi.setSystemTime(new Date(2026, 2, 5, 12))
		s.write([{ row: 'r1', field: 'name', value: 'x' }])
		read.length = 0
		void s.column('when')
		// Every row but the one written, whose copy doesn't count.
		expect(new Set(read.filter((x) => x.endsWith('.due'))).size).toBe(49)
	})
})

describe('MemorySource typedIn', () => {
	it.each([true, false])('counts the values typed over a formula, as the cells say, through any change (raw %s)', (raw) => {
		const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, values: { name: `R${i}`, n: i, ...(i % 5 ? {} : { label: 'mine' }) } })), { raw })
		const plain = (f: string) => s.rows.filter((id) => s.cell(id, f).origin === 'typed').length
		const seen: number[] = []
		const stop = $effect.root(() => {
			const label = $derived(s.typedIn('label'))
			$effect(() => void seen.push(label))
		})
		flushSync()
		for (let k = 0; k < 120; k++) {
			const any = () => s.rows[rnd(s.rows.length)]
			const kind = rnd(12)
			if (kind < 4) s.write([{ row: any(), field: ['label', 'twice', 'n'][rnd(3)], value: k }])
			if (kind === 4 || kind === 5) s.write([{ row: any(), field: 'label', revert: true }])
			if (kind === 6) s.addRow()
			if (kind === 7 && s.rows.length > 4) s.removeRows([any()])
			if (kind === 8) s.undo()
			if (kind === 9) s.redo()
			if (kind === 10) s.put({ id: `p${rnd(20)}`, values: { name: 'P', label: 'put' } })
			if (kind === 11 && !rnd(4)) s.load(s.data.slice(0, 20).map((r) => ({ id: r.id, values: { n: 1, ...(rnd(2) ? { label: 'x' } : {}) } })))
			flushSync()
			expect([s.typedIn('label'), s.typedIn('twice'), s.typedIn('name')], `${k}`).toEqual([plain('label'), plain('twice'), 0])
			expect(seen.at(-1)).toBe(plain('label'))
		}
		s.setFormula('label', '{Name}!')
		flushSync()
		expect(seen.at(-1)).toBe(plain('label'))
		s.setFormula('label', undefined)
		expect(s.typedIn('label')).toBe(0)
		stop()
	})

	it('works no formula out, and looks at one row when one is written', () => {
		const { rows } = counted(2000)
		let ran = 0
		const s = new MemorySource(FIELDS, rows, { formulas: { run: (_f, _fields, read) => (ran++, { value: Number(read('n')) }) } })
		expect(s.typedIn('twice')).toBe(0)
		s.write([{ row: 'r5', field: 'twice', value: 1 }])
		expect(s.typedIn('twice')).toBe(1)
		s.undo()
		expect(s.typedIn('twice')).toBe(0)
		expect(ran).toBe(0)
	})
})
