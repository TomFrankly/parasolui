import { describe, expect, it } from 'vitest'
import { MemorySource } from '@parasolui/views'
import type { Field } from '@parasolui/views/core'
import '../index'
import { builtinFormulaFunctions, createFormulaRegistry } from '../registry'
import { formulaRunner, formulaValueOfCell } from './runner'

const fields: Field[] = [
	{ id: 'name', name: 'Name', type: 'text' },
	{ id: 'hp', name: 'HP', type: 'number' },
	{ id: 'kind', name: 'Kind', type: 'choice', options: [{ id: 'k1', label: 'Paintings' }] },
	{ id: 'bulk', name: 'Bulk', type: 'number', readOnly: true, formula: '{{ref:hp}} * 2' },
	{ id: 'tag', name: 'Tag', type: 'text', readOnly: true, formula: '{{ref:name}} + " " + {{ref:kind}}' },
]
const rows = [{ id: 'r1', values: { name: 'Water Lilies', hp: 45, kind: 'k1' } }]

describe('formulaRunner', () => {
	it('reads choices by their labels', () => {
		expect(formulaValueOfCell('k1', fields[2])).toEqual({ type: 'text', value: 'Paintings' })
		expect(formulaValueOfCell(null, fields[1])).toEqual({ type: 'empty' })
	})

	it('computes formula cells in a MemorySource', () => {
		const source = new MemorySource(fields, rows, { formulas: formulaRunner() })
		expect(source.cell('r1', 'bulk')).toMatchObject({ value: 90, origin: 'formula' })
		expect(source.cell('r1', 'tag')).toMatchObject({ value: 'Water Lilies Paintings', origin: 'formula' })
	})

	it('shows an error when the result does not fit the field', () => {
		const bad = fields.map((f) => (f.id === 'bulk' ? { ...f, formula: '"forty" * 2' } : f))
		const cell = new MemorySource(bad, rows, { formulas: formulaRunner() }).cell('r1', 'bulk')
		expect(cell.error).toMatch(/number/)
		const wrong = fields.map((f) => (f.id === 'bulk' ? { ...f, formula: '"forty"' } : f))
		expect(new MemorySource(wrong, rows, { formulas: formulaRunner() }).cell('r1', 'bulk').error).toBe(
			'This formula gives text here, not a number.',
		)
	})

	it('gives the field its formula type when the formula changes', () => {
		const source = new MemorySource(fields, rows, { formulas: formulaRunner() })
		source.setFormula!('bulk', '{{ref:hp}} > 10')
		expect(source.fields.find((f) => f.id === 'bulk')?.type).toBe('checkbox')
		expect(source.cell('r1', 'bulk').value).toBe(true)
	})

	it('reads each field once in a row, so a chain of formulas naming the one before twice stays a chain', () => {
		const chain: Field[] = [{ id: 'c0', name: 'C0', type: 'number' }, ...Array.from({ length: 8 }, (_, i): Field => ({ id: `c${i + 1}`, name: `C${i + 1}`, type: 'number', readOnly: true, formula: `{{ref:c${i}}} + {{ref:c${i}}}` }))]
		const runner = formulaRunner()
		let runs = 0
		const value = (id: string): number => {
			if (id === 'c0') return 3
			runs++
			return runner.run(chain.find((f) => f.id === id)!, chain, value).value as number
		}
		expect(value('c8')).toBe(3 * 2 ** 8)
		expect(runs).toBe(8)
	})

	it("gives a function of the app's own a value it may change", () => {
		const sorts = { ...builtinFormulaFunctions.find((spec) => spec.name === 'last')!, name: 'backwards', impl: ([list]: unknown[]) => ((list as { value: unknown[] }).value.reverse(), list) } as (typeof builtinFormulaFunctions)[number]
		const registry = createFormulaRegistry([...builtinFormulaFunctions, sorts])
		const field: Field = { id: 'f', name: 'F', type: 'text', formula: 'backwards({{ref:s}}).join("") + {{ref:s}}.join("")' }
		const all: Field[] = [{ id: 's', name: 'S', type: 'multi', options: [{ id: '1', label: 'a' }, { id: '2', label: 'b' }] }, field]
		for (let i = 0; i < 2; i++) expect(formulaRunner({ registry }).run(field, all, () => ['1', '2'])).toEqual({ value: 'baab' })
	})
})
