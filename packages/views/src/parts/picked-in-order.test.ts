import { expect, it } from 'vitest'
import type { ViewModel } from '../view-model.svelte'
import { pickedInOrder } from './items'

it('lists the selected rows as going over every row does, asking about none of them unless all are', () => {
	let seed = 21
	const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
	for (let run = 0; run < 1500; run++) {
		const rows = Array.from({ length: rnd(3) ? rnd(40) : 200 + rnd(400) }, (_, i) => `r${i}`)
		for (let i = rows.length - 1; i > 0; i--) if (run % 2) [rows[i], rows[(i * 7) % (i + 1)]] = [rows[(i * 7) % (i + 1)], rows[i]]
		// Some selected twice, some no longer listed.
		const picked = Array.from({ length: rnd(rnd(2) ? 6 : 60) }, () => (rnd(9) ? (rows[rnd(rows.length || 1)] ?? 'gone') : `gone${rnd(3)}`))
		const all = !rnd(6)
		const set = new Set(picked)
		let asked = 0
		const isRow = (id: string) => (asked++, all !== set.has(id))
		const vm = { rows, sel: { all, rows: all ? [] : picked, isRow } } as unknown as ViewModel
		expect(pickedInOrder(vm), `run ${run}`).toEqual(rows.filter((r) => all !== set.has(r)))
		if (!all) expect(asked).toBe(0)
	}
})
