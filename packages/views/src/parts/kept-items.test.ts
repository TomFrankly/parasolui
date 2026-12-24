import { describe, expect, it } from 'vitest'
import { groupedPlaces, keptItems } from './kept-items'

type Item = { key: string; id: string }
const list = () => {
	let made = 0
	const kept = keptItems(
		(it: Item) => it.id,
		(id, group) => (made++, { key: `${group}|${id}`, id }),
	)
	return { kept, made: () => made }
}
const ids = (n: number) => Array.from({ length: n }, (_, i) => `r${i}`)

describe('keptItems', () => {
	it('gives one item a row, in order, whatever changed since', () => {
		let seed = 3
		const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
		for (let run = 0; run < 400; run++) {
			const { kept } = list()
			let next = 0
			const rows: string[][] = [[], [], []]
			for (let step = 0; step < 12; step++) {
				const g = rows[rnd(3)]
				for (let k = rnd(4); k--; ) {
					const at = rnd(g.length + 1)
					const what = rnd(6)
					if (what < 2) g.splice(at, 0, ...ids(rnd(5)).map(() => `n${next++}`))
					else if (what === 2) g.splice(at, rnd(4))
					else if (what === 3) g.splice(rnd(g.length + 1), 0, ...g.splice(at, 1 + rnd(3)))
					else if (what === 4) g.reverse()
					// The same row twice, as a source might list it.
					else if (g.length) g.push(g[rnd(g.length)])
				}
				const itemsOf = kept()
				rows.forEach((r, k) => {
					if (rnd(8)) expect(itemsOf(r, `${k}`), `run ${run} step ${step}`).toEqual(r.map((id) => ({ key: `${k}|${id}`, id })))
				})
			}
		}
	})

	it('makes only the rows that are new', () => {
		const { kept, made } = list()
		const rows = ids(1000)
		const first = kept()(rows)
		expect(made()).toBe(1000)
		const cost = (next: string[]) => {
			const before = made()
			const out = kept()(next)
			return [made() - before, out] as const
		}
		const [none, same] = cost(rows)
		expect(none).toBe(0)
		expect(same.every((it, i) => it === first[i])).toBe(true)
		expect(cost([...rows, 'x'])[0]).toBe(1)
		expect(cost(['y', ...rows])[0]).toBe(1)
		expect(cost(rows)[0]).toBe(0)
		// Three rows deleted from the middle, and undone.
		expect(cost([...rows.slice(0, 400), ...rows.slice(403)])[0]).toBe(0)
		expect(cost(rows)[0]).toBe(3)
		// One moved from near the top to near the end, and back.
		const moved = [...rows.slice(0, 5), ...rows.slice(6, 900), rows[5], ...rows.slice(900)]
		expect(cost(moved)[0]).toBe(1)
		expect(cost(rows)[0]).toBe(1)
	})

	it('lets go of a group not listed this time', () => {
		const { kept, made } = list()
		kept()(ids(10), 'a')
		kept()(ids(10), 'b')
		kept()(ids(10), 'a')
		expect(made()).toBe(30)
	})
})

describe('groupedPlaces', () => {
	it('says where each item is in the list written out', () => {
		let seed = 9
		const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
		for (let run = 0; run < 1000; run++) {
			let n = 0
			const groups = Array.from({ length: rnd(7) }, (_, k) => ({ key: `k${k}`, rows: ids(rnd(4) * rnd(3)).map(() => `r${n++}`), collapsed: !rnd(4), more: rnd(3) ? undefined : 5 }))
			const items: string[] = []
			const shown: string[] = []
			for (const g of groups) {
				items.push(`head ${g.key}`)
				if (g.collapsed) continue
				for (const id of g.rows) items.push(`row ${id}`), shown.push(id)
				if (g.more) items.push(`more ${g.key}`)
			}
			const at = groupedPlaces(groups, (id) => shown.indexOf(id))
			for (const g of [...groups, { key: 'gone', rows: ['gone'] }]) {
				expect(at.head(g.key), `run ${run}`).toBe(items.indexOf(`head ${g.key}`))
				expect(at.more(g.key), `run ${run}`).toBe(items.indexOf(`more ${g.key}`))
				for (const id of g.rows) expect(at.row(id), `run ${run} ${id}`).toBe(items.indexOf(`row ${id}`))
			}
		}
	})
})
