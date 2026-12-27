import { afterEach, expect, it, vi } from 'vitest'
import type { Field } from '../core/model'
import { runQuery } from '../core/query'
import { makeView } from '../core/view'
import { MemorySource } from '../sources/memory.svelte'
import { Selection } from '../selection.svelte'
import type { ViewModel } from '../view-model.svelte'
import { pickedInOrder } from './items'

afterEach(() => vi.unstubAllGlobals())

const over = (rows: string[]) => {
	const sel = new Selection(() => rows, () => [], () => rows)
	return { sel, vm: { rows, sel } as unknown as ViewModel }
}

it('lists the selected rows as going over every row does', () => {
	let seed = 21
	const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
	for (let run = 0; run < 1500; run++) {
		const rows = Array.from({ length: rnd(3) ? rnd(40) : 200 + rnd(400) }, (_, i) => `r${i}`)
		for (let i = rows.length - 1; i > 0; i--) if (run % 2) [rows[i], rows[(i * 7) % (i + 1)]] = [rows[(i * 7) % (i + 1)], rows[i]]
		// Some selected twice, some no longer listed.
		const picked = Array.from({ length: rnd(rnd(2) ? 6 : 60) }, () => (rnd(9) ? (rows[rnd(rows.length || 1)] ?? 'gone') : `gone${rnd(3)}`))
		const all = !rnd(6)
		const set = new Set(picked)
		const { sel, vm } = over(rows)
		if (all) ((sel.all = true), (sel.except = set))
		else sel.rows = picked
		expect(pickedInOrder(vm), `run ${run}`).toEqual(rows.filter((r) => all !== set.has(r)))
	}
})

it('select all over 100,000 rows makes no set of them, and asks about none', () => {
	const fields: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }]
	const source = new MemorySource(fields, Array.from({ length: 100_000 }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}` } })))
	const { rows } = runQuery(source, makeView(fields))
	const { sel, vm } = over(rows)
	sel.selectAllRows()
	pickedInOrder(vm)
	sel.clear()
	let held = 0
	vi.stubGlobal('Set', class<T> extends Set<T> {
		constructor(of?: Iterable<T>) {
			super(of)
			held += this.size
		}
	})
	const asked = vi.spyOn(sel, 'isRow')
	sel.selectAllRows()
	const picked = pickedInOrder(vm)
	expect(held).toBeLessThan(10)
	expect(asked).not.toHaveBeenCalled()
	expect(picked).toEqual(rows)
})
