// A row's object can hold a key with no value in it (`{ visit: undefined }`): it reads as a row without the key does, everywhere.
import { describe, expect, it } from 'vitest'
import { MemorySource } from '../sources/memory.svelte'
import type { Field } from './model'
import { runQuery } from './query'
import { formatValue, isEmpty } from './types'
import { makeView } from './view'

const OPTIONS = [{ id: 'a', label: 'A' }]
const FIELDS: Field[] = (['text', 'number', 'date', 'choice', 'multi', 'checkbox', 'url', 'email', 'phone', 'image', 'ref'] as const).map((type) => ({ id: type, name: type, type, options: OPTIONS }))

describe.each(FIELDS.map((f) => [f.type, f] as const))('a %s value given as undefined', (_, f) => {
	const source = (values: Record<string, unknown>) =>
		new MemorySource([{ id: 'name', name: 'Name', type: 'text', primary: true }, structuredClone(f)], [
			{ id: 'r1', values: { name: 'One', ...values } as never },
			{ id: 'r2', values: { name: 'Two' } },
		])
	const [given, left] = [() => source({ [f.id]: undefined }), () => source({})]

	it('reads, formats and counts as a missing one', () => {
		const none = undefined as never
		expect(isEmpty(none)).toBe(true)
		expect(formatValue(none, f)).toBe(formatValue(null, f))
		expect(formatValue(given().cell('r1', f.id).value, f)).toBe(formatValue(left().cell('r1', f.id).value, f))
	})

	it('searches, filters, sorts and groups as a missing one', () => {
		for (const patch of [
			{ search: 'undefined' },
			{ search: 'o' },
			{ sorts: [{ field: f.id, dir: 'asc' as const }] },
			{ sorts: [{ field: f.id, dir: 'desc' as const }] },
			{ filters: [{ id: 'x', field: f.id, op: 'empty' }] },
			{ filters: [{ id: 'x', field: f.id, op: 'filled' }] },
			{ group: { field: f.id } },
		]) {
			const run = (s: MemorySource) => {
				const { rows, groups } = runQuery(s, makeView(s.fields, { fields: s.fields.map((x) => ({ id: x.id })), ...patch } as never))
				return { rows, groups: groups?.map((g) => [g.key, g.label, g.rows]) }
			}
			expect(run(given()), JSON.stringify(patch)).toEqual(run(left()))
		}
	})
})
