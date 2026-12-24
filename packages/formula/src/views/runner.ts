/**
 * The formula language as @parasolui/views' FormulaRunner: a property's formula reads the row's other
 * properties as `{{ref:<field id>}}`, and its result takes the field's type.
 *
 *   new MemorySource(fields, rows, { formulas: formulaRunner() })
 *
 * A formula property is a field with a `formula` and `readOnly`: `setFormula` gives it the type its
 * formula has (a number sorts as a number, a date groups by month, a list is a multi-choice).
 */
import type { Field, FieldType, FormulaRunner, Value } from '@parasolui/views/core'
import { formatValue, isRich, plainText } from '@parasolui/views/core'
import type { FormulaRegexEngine, FormulaRegistry, FormulaValue, FormulaValueType } from '../types'
import { prepareFormula, runOwnFormula, type ParsedFormula } from '../evaluator'
import { builtinFormulaRegistry } from '../registry'
import { Kept } from '../kept'
import { EMPTY, typeLabel } from '../values'
import { fieldTypeOf, formulaSet, storedValue } from '../compute'

export type FormulaRunnerOptions = {
	registry?: FormulaRegistry
	/** The clock for `now()` and `today()`. Default: the real time. */
	now?: () => Date
	regex?: FormulaRegexEngine
}

/** A field's value as a formula reads it: choices by their labels, rich text as its text, a relation as its names. */
export function formulaValueOfCell(v: Value, f: Field): FormulaValue {
	if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return EMPTY
	switch (f.type) {
		case 'number':
			return typeof v === 'number' && Number.isFinite(v) ? { type: 'number', value: v } : EMPTY
		case 'checkbox':
			return { type: 'boolean', value: v === true }
		case 'date':
			return typeof v === 'string' && Number.isFinite(Date.parse(v)) ? { type: 'date', value: { start: v, end: null } } : EMPTY
		case 'multi':
		case 'ref': {
			const ids = Array.isArray(v) ? v : [String(v)]
			const one: Field = { ...f, many: false, type: f.type === 'multi' ? 'choice' : 'ref' }
			return { type: 'list', value: ids.map((id) => ({ type: 'text', value: formatValue(id, one) })) }
		}
		default:
			if (isRich(v)) return { type: 'text', value: plainText(v) }
			return { type: 'text', value: typeof v === 'string' ? (f.type === 'choice' ? formatValue(v, f) : v) : formatValue(v, f) }
	}
}

/** Whether a value fits a field of this type (a number in a Number field, …). */
function fits(value: FormulaValue, type: FieldType): boolean {
	if (value.type === 'empty') return true
	if (type === 'number') return value.type === 'number'
	if (type === 'checkbox') return value.type === 'boolean'
	if (type === 'date') return value.type === 'date'
	return true
}

const NOUN: Partial<Record<FieldType, string>> = { number: 'a number', checkbox: 'true or false', date: 'a date' }

export function formulaRunner(options: FormulaRunnerOptions = {}): FormulaRunner & {
	/** The formula's type from its text, before any row runs it. */
	valueType(formula: string, field: Field, fields: readonly Field[]): FormulaValueType
} {
	const registry = options.registry ?? builtinFormulaRegistry
	const parsed = new Kept<ParsedFormula>(500)
	const byIdOf = new WeakMap<readonly Field[], Map<string, Field>>()
	const valueType = (formula: string, field: Field, fields: readonly Field[]) => {
		const props = fields.map((g) => ({ id: g.id, name: g.name, type: g.type, formula: g.id === field.id ? formula : g.readOnly ? g.formula : undefined }))
		return formulaSet(props, registry).resultType(field.id)
	}
	return {
		valueType,
		run(field, fields, read) {
			let byId = byIdOf.get(fields)
			if (!byId) byIdOf.set(fields, (byId = new Map(fields.map((g) => [g.id, g]))))
			const ids = byId
			/** What this row's fields hold: reading one that's a formula runs it, however often this one names it. */
			const got: { key: string; value: Value }[] = []
			const run = runOwnFormula(parsed.get(field.formula ?? '', prepareFormula), {
				registry,
				now: options.now,
				regex: options.regex,
				resolveVariable: (key) => {
					const g = ids.get(key)
					if (!g) return EMPTY
					let held = got.find((known) => known.key === key)
					if (!held) got.push((held = { key, value: read(key) }))
					return formulaValueOfCell(held.value, g)
				},
			})
			if (run.errors.length) return { value: null, error: run.errors[0].message }
			const value = run.value ?? EMPTY
			if (!fits(value, field.type)) return { value: null, error: `This formula gives ${typeLabel(value.type)} here, not ${NOUN[field.type]}.` }
			return { value: storedValue(value, field.type) as Value }
		},
		resultType(formula, field, fields) {
			const t = valueType(formula, field, fields)
			return t === 'any' || t === 'empty' ? undefined : fieldTypeOf(t)
		},
	}
}
