// `cell` hands back the object it gave last for a value that's the same (raw rows), so writing one
// value in a row draws that value and not the row's others. Every answer is checked against what the
// row holds, read plainly.
import { flushSync } from 'svelte'
import { describe, expect, it, vi } from 'vitest'
import type { CellData, Field, Value } from '../core/model'
import { MemorySource } from './memory.svelte'

const fields: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'Count', type: 'number' },
	{ id: 'tags', name: 'Tags', type: 'multi', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] },
	{ id: 'done', name: 'Done', type: 'checkbox' },
	{ id: 'link', name: 'Link', type: 'ref' },
	{ id: 'both', name: 'Both', type: 'text', formula: '{Name}: {Count}' },
]
const make = (raw = true) => new MemorySource(structuredClone(fields), Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}`, n: i, tags: ['a'] } as Record<string, Value> })), { raw })

/** How many times each value of a row is drawn again while `change` runs. */
function redraws(s: MemorySource, row: string, change: () => void): Record<string, number> {
	const n: Record<string, number> = {}
	const stop = $effect.root(() => {
		for (const f of fields) {
			const d = $derived(s.cell(row, f.id))
			$effect(() => {
				void d
				n[f.id] = (n[f.id] ?? -1) + 1
			})
		}
	})
	flushSync()
	change()
	flushSync()
	stop()
	return Object.fromEntries(Object.entries(n).filter(([, k]) => k))
}

/** A read from something drawn, whose answers are the ones kept. */
function drawn(s: MemorySource, row: string, field: string): CellData {
	let d!: CellData
	const stop = $effect.root(() => {
		$effect(() => {
			d = s.cell(row, field)
		})
	})
	flushSync()
	stop()
	return d
}

describe('cell', () => {
	it('draws again only the value written, and those worked out from it', () => {
		const s = make()
		expect(redraws(s, 'r1', () => s.write([{ row: 'r1', field: 'done', value: true }]))).toEqual({ done: 1, link: 1 })
		// `link`: what it points at can be renamed with nothing here changing, so it's drawn as ever.
		expect(redraws(s, 'r1', () => s.write([{ row: 'r1', field: 'n', value: 9 }]))).toEqual({ n: 1, link: 1, both: 1 })
		expect(redraws(s, 'r1', () => s.undo())).toEqual({ n: 1, link: 1, both: 1 })
		expect(redraws(s, 'r1', () => s.write([{ row: 'r2', field: 'n', value: 9 }]))).toEqual({})
	})

	it('gives a new answer on another day, as a date can read otherwise then', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 30, 12) })
		const s = make()
		const first = drawn(s, 'r1', 'name')
		vi.setSystemTime(Date.now() + 86_400_000)
		await Promise.resolve()
		expect(drawn(s, 'r1', 'name')).not.toBe(first)
		expect(drawn(s, 'r1', 'name')).toEqual(first)
		vi.useRealTimers()
	})

	it('never answers with what a value was', () => {
		const s = make()
		const cell = (f: string) => drawn(s, 'r1', f)
		expect(cell('name')).toBe(cell('name'))
		s.write([{ row: 'r1', field: 'name', value: 'New' }])
		expect(cell('name')).toEqual({ value: 'New', origin: 'typed' })
		expect(cell('both')).toEqual({ value: 'New: 1', origin: 'formula' })
		s.write([{ row: 'r1', field: 'both', value: 'New: 1' }])
		expect(cell('both')).toEqual({ value: 'New: 1', origin: 'typed', formula: 'New: 1' })
		s.write([{ row: 'r1', field: 'n', revert: true }])
		expect(cell('n')).toEqual({ value: null, origin: 'none' })
		s.undo()
		expect(cell('n')).toEqual({ value: 1, origin: 'typed' })
		s.data = [{ id: 'r1', values: { n: -0 } }]
		expect(cell('n').value).toBe(-0)
		expect(cell('name')).toEqual({ value: null, origin: 'none' })
		s.data = [{ id: 'r1', values: { n: 0 } }]
		expect(cell('n').value).toBe(0)
		expect(drawn(s, 'r2', 'n')).toEqual({ value: null, origin: 'none' })
	})

	it('answers afresh when the caller changed the object, or a list in it', () => {
		const s = make()
		const got = drawn(s, 'r1', 'name')
		got.value = 'mine'
		expect(drawn(s, 'r1', 'name')).toEqual({ value: 'Row 1', origin: 'typed' })
		const none = drawn(s, 'r1', 'done')
		none.origin = 'typed'
		expect(drawn(s, 'r1', 'done')).toEqual({ value: false, origin: 'none' })
		// A list changed in place and written back is a new answer, so it's drawn.
		const tags = drawn(s, 'r1', 'tags')
		;(tags.value as string[]).push('b')
		s.write([{ row: 'r1', field: 'tags', value: tags.value }])
		expect(drawn(s, 'r1', 'tags')).not.toBe(tags)
		expect(drawn(s, 'r1', 'tags').value).toEqual(['a', 'b'])
	})

	it('keeps answers for some rows only', () => {
		const s = new MemorySource(structuredClone(fields), Array.from({ length: 5000 }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}` } })), { raw: true })
		const first = drawn(s, 'r0', 'name')
		expect(drawn(s, 'r0', 'name')).toBe(first)
		for (let k = 1; k < 2500; k++) drawn(s, `r${k}`, 'name')
		expect(drawn(s, 'r0', 'name')).toEqual(first)
		expect(drawn(s, 'r0', 'name')).not.toBe(first)
	})

	it('keeps none for an app that goes over every row, and what was drawn before stays', () => {
		const s = new MemorySource(structuredClone(fields), Array.from({ length: 30_000 }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}` } })), { raw: true })
		const first = drawn(s, 'r0', 'name')
		for (const id of s.rows) s.cell(id, 'name')
		expect(drawn(s, 'r0', 'name')).toBe(first)
		const last: { first?: CellData; again?: CellData } = {}
		const stop = $effect.root(() => {
			$effect(() => {
				for (const id of s.rows) last.again = s.cell(id, 'name')
				last.first = s.cell('r29999', 'name')
			})
		})
		flushSync()
		stop()
		// Past what a view draws in one go: read plainly, as cheap as without any of this.
		expect(last.first).toEqual(last.again)
		expect(last.first).not.toBe(last.again)
	})
})
