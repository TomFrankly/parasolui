// A source's formula runner (MemorySourceOptions.formulas): the app passes in a formula language, and
// formula cells come from it with its errors. Without one, `{Field}` templates work as before.
import '@testing-library/jest-dom/vitest'
import { flushSync } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { MemorySource, type MemoryRow } from './memory.svelte'
import CellValue from '../parts/CellValue.svelte'
import type { Field, FormulaRunner } from '../core/model'

afterEach(cleanup)

const fields = (): Field[] => [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
	{ id: 'calc', name: 'Calc', type: 'number', readOnly: true, formula: 'double n' },
]
const rows = (): MemoryRow[] => [{ id: 'a', values: { name: 'A', n: 4 } }]

/** A toy language: `double <field>` doubles a number; anything else is an error. */
const toy: FormulaRunner = {
	run(field, _fields, read) {
		const m = /^double (\w+)$/.exec(field.formula ?? '')
		if (!m) return { value: null, error: "Can't read this formula." }
		return { value: Number(read(m[1])) * 2 }
	},
	resultType: (formula) => (formula.startsWith('double') ? 'number' : 'text'),
}

describe('MemorySource formulas', () => {
	it('computes formula cells with the runner it is given', () => {
		const s = new MemorySource(fields(), rows(), { formulas: toy })
		expect(s.cell('a', 'calc')).toEqual({ value: 8, origin: 'formula' })
	})

	it('passes the runner’s error with the cell', () => {
		const f = fields()
		f[2].formula = 'triple n'
		const s = new MemorySource(f, rows(), { formulas: toy })
		expect(s.cell('a', 'calc')).toMatchObject({ value: null, origin: 'formula', error: "Can't read this formula." })
	})

	it('gives a computed field the type its new formula has', () => {
		const s = new MemorySource(fields(), rows(), { formulas: toy })
		s.setFormula('calc', 'something else')
		expect(s.fields.find((f) => f.id === 'calc')?.type).toBe('text')
	})

	it('keeps {Field} templates without a runner', () => {
		const f = fields()
		f[2] = { id: 'calc', name: 'Calc', type: 'text', formula: '{Name}!' }
		expect(new MemorySource(f, rows()).cell('a', 'calc').value).toBe('A!')
	})
})

describe('FormulaRunner reads', () => {
	const FIELDS: Field[] = [
		{ id: 'n', name: 'N', type: 'number', primary: true },
		{ id: 'm', name: 'M', type: 'number' },
		{ id: 'other', name: 'Other', type: 'number' },
		...['n', 'm', 'double', 'late'].map((of, i): Field => ({ id: ['double', 'triple', 'four', 'loose'][i], name: of, type: 'number', readOnly: true, formula: of })),
	]
	const outside = { late: 1 }
	/** Each formula is the name of what it doubles; `late` also reads something outside, and says so. */
	const runner = (ran: { n: number }, says = true): FormulaRunner => ({
		run: (f, _fields, read) => (ran.n++, { value: f.formula === 'late' ? Number(read('n')) * outside.late : Number(read(f.formula!)) * 2 }),
		...(says ? { reads: (f) => (f.formula === 'late' ? null : [f.formula!]) } : {}),
	})

	it('has a write work out only the rows and formulas it can change', () => {
		const rows = Array.from({ length: 500 }, (_, i) => ({ id: `r${i}`, values: { n: i, m: 1, other: 0 } }))
		for (const says of [true, false]) {
			const ran = { n: 0 }
			const s = new MemorySource(FIELDS, rows, { formulas: runner(ran, says) })
			const columns = () => ['double', 'triple', 'four', 'loose'].map((f) => s.column(f))
			const cost = (write: () => void) => {
				columns()
				ran.n = 0
				write()
				const now = columns()
				const n = ran.n
				const plain = new MemorySource(FIELDS, s.data.map((r) => ({ id: r.id, values: { ...r.values } })), { formulas: runner({ n: 0 }) })
				expect(now).toEqual(['double', 'triple', 'four', 'loose'].map((f) => plain.column(f)))
				return n
			}
			const whole = 500 + 500 + 1000 + 500
			// `double` in one row, `four` (which reads it) in one, `loose` in every row.
			expect(cost(() => s.write([{ row: 'r3', field: 'n', value: 7 }]))).toBe(says ? 1 + 2 + 500 : whole)
			expect(cost(() => s.write([{ row: 'r3', field: 'other', value: 7 }]))).toBe(says ? 500 : whole)
			expect(cost(() => s.removeRows(['r9']))).toBeLessThanOrEqual(whole)
			expect(cost(() => (s.undo(), s.undo()))).toBeLessThanOrEqual(whole)
			// Another runner in its place: what the first one said no longer counts.
			outside.late = 5
			s.formulas = runner(ran, says)
			expect(cost(() => s.write([{ row: 'r4', field: 'n', value: 1 }]))).toBe(whole)
			outside.late = 1
		}
	})
})

describe('CellValue error', () => {
	it('draws a formula error in place of the value', () => {
		const { getByTestId } = render(CellValue, { field: fields()[2], value: null, error: 'Not a number.' })
		const el = getByTestId('formula-error')
		expect(el).toHaveTextContent('Not a number.')
		expect(el).toHaveAttribute('role', 'note')
	})

	describe('a formula that reads something outside the source', () => {
		let rate = 2
		const rated: FormulaRunner = { run: (_field, _fields, read) => ({ value: Number(read('n')) * rate }) }

		for (const raw of [true, false]) {
			it(`recalculate() works it out again, and keeps the rows and the undo steps (${raw ? 'raw' : 'deep'})`, () => {
				rate = 2
				const s = new MemorySource(fields(), rows(), { formulas: rated, raw })
				s.write([{ row: 'a', field: 'n', value: 5 }])
				const events = vi.fn()
				s.subscribe(events)
				const seen: unknown[] = []
				const stop = $effect.root(() => {
					$effect(() => void seen.push([s.cell('a', 'calc').value, ...s.column!('calc')]))
				})
				flushSync()
				const data = s.data
				rate = 3
				expect(s.column!('calc')).toEqual([10])
				s.recalculate()
				flushSync()
				expect(seen).toEqual([[10, 10], [15, 15]])
				expect(s.data).toBe(data)
				expect(events).not.toHaveBeenCalled()
				s.undo()
				expect([s.cell('a', 'n').value, s.cell('a', 'calc').value]).toEqual([4, 12])
				stop()
			})
		}

		it('recalculate({ fields, rows }) works out only those, and ends as working out everything does', () => {
			let seed = 11
			const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)
			const FIELDS: Field[] = [
				{ id: 'n', name: 'N', type: 'number', primary: true },
				...['a', 'b', 'c', 'd'].map((id): Field => ({ id, name: id, type: 'number', readOnly: true, formula: id })),
			]
			const ids = Array.from({ length: 200 }, (_, i) => `r${i}`)
			const rates = { a: ids.map((_, i) => i), b: ids.map(() => 1) }
			let ran = 0
			// `a` and `b` read rates outside; `c` reads `a`; `d` reads neither. Row by row, by the row's own `n`.
			const runner: FormulaRunner = {
				run(f, _fields, read) {
					ran++
					const n = Number(read('n'))
					return { value: f.id === 'a' || f.id === 'b' ? rates[f.id][n] * 10 : f.id === 'c' ? Number(read('a')) + 1 : n }
				},
			}
			const make = () => new MemorySource(FIELDS, ids.map((id, i) => ({ id, values: { n: i } })), { formulas: runner })
			const s = make()
			const shown = ids.slice(0, 20)
			const drawn = new Map<string, unknown>()
			const stop = $effect.root(() => {
				for (const f of ['a', 'b', 'c', 'd']) {
					if (f !== 'b') $effect(() => void drawn.set(f, s.column(f).join()))
					for (const id of shown) $effect(() => void drawn.set(`${id} ${f}`, s.cell(id, f).value))
				}
			})
			flushSync()
			for (let step = 0; step < 60; step++) {
				const of = rnd(2) ? 'a' : 'b'
				const rows = Array.from({ length: 1 + rnd(3) }, () => rnd(ids.length))
				const whole = rnd(4) === 0
				for (const i of whole ? ids.keys() : rows) rates[of][i] = step + i
				const named = { ...(rnd(3) ? { fields: [of] } : {}), ...(whole ? {} : { rows: s.data.filter((r) => rows.includes(Number(r.values.n))).map((r) => r.id) }) }
				s.recalculate(whole && !named.fields ? undefined : named)
				if (rnd(5) === 0) s.write([{ row: ids[rnd(200)], field: 'n', value: rnd(200) }])
				flushSync()
				const plain = make()
				plain.load(s.data.map((r) => ({ id: r.id, values: { ...r.values } })))
				for (const f of ['a', 'b', 'c', 'd']) {
					expect(s.column(f)).toEqual(plain.column(f))
					if (f !== 'b') expect(drawn.get(f)).toBe(plain.column(f).join())
					for (const id of shown) expect(drawn.get(`${id} ${f}`)).toBe(plain.cell(id, f).value)
				}
			}
			ran = 0
			s.recalculate({ rows: ['r3'] })
			flushSync()
			// Row 3's four cells and its place in the three columns shown (`c` runs `a` as well).
			expect(ran).toBeLessThan(12)
			stop()
		})

		it('can be called from an effect that reads what changed', () => {
			let from = $state(2)
			const s = new MemorySource(fields(), rows(), { formulas: rated })
			let ran = 0
			const stop = $effect.root(() => {
				$effect(() => {
					rate = from
					ran++
					s.recalculate()
				})
			})
			flushSync()
			from = 10
			flushSync()
			expect([ran, s.cell('a', 'calc').value]).toEqual([2, 40])
			stop()
		})
	})
})
