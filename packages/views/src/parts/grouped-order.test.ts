// A grouped layout's items by place (GroupedOrder): the same items, in the same places, as the list
// of every heading and row a layout makes, worked out from the groups alone.
import { describe, expect, it } from 'vitest'
import type { RowGroup } from '../core'
import { GroupedOrder } from './grouped-order'

const group = (key: string, n: number, collapsed = false): RowGroup => ({ key, label: key, rows: Array.from({ length: n }, (_, i) => `${key}${i}`), collapsed })

describe('GroupedOrder', () => {
	const groups = [group('a', 3), group('b', 0), group('c', 4, true), group('d', 2)]
	// Each group's heading, its rows unless folded, and its New line.
	const every = groups.flatMap((g) => [`head ${g.key}`, ...(g.collapsed ? [] : g.rows), `new ${g.key}`])
	const order = new GroupedOrder(groups, () => 1)
	const name = (i: number) => {
		const { k, j } = order.at(i)
		const g = groups[k]
		const n = g.collapsed ? 0 : g.rows.length
		return j < 0 ? `head ${g.key}` : j < n ? g.rows[j] : `new ${g.key}`
	}

	it('has every item, in the order a list of them would', () => {
		expect(order.count).toBe(every.length)
		expect(Array.from({ length: order.count }, (_, i) => name(i))).toEqual(every)
	})

	it('finds a heading, a row and the first group a row shows in by place', () => {
		expect(order.head(order.group('d'))).toBe(every.indexOf('head d'))
		expect(order.rowIn(order.group('d'), 'd1')).toBe(every.indexOf('d1'))
		// A folded group's rows aren't drawn.
		expect(order.rowIn(order.group('c'), 'c0')).toBe(-1)
		expect(order.rowIn(order.group('a'), 'd1')).toBe(-1)
		expect(order.group('nope')).toBe(-1)
		expect(order.firstGroupOf('d0')).toBe(3)
		expect(order.firstGroupOf('c0')).toBe(-1)
	})

	it('is the list of every item written out, whatever the groups hold', () => {
		let seed = 9
		const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
		for (let run = 0; run < 1000; run++) {
			const groups = Array.from({ length: rnd(7) }, (_, k) => ({ ...group(`g${k}-`, rnd(4) * rnd(3), !rnd(4)), more: rnd(3) ? undefined : 5 }))
			// One item a row, as a list has them, or a line of up to three, as a gallery does.
			const wide = 1 + rnd(3)
			const more = (g: RowGroup) => !g.collapsed && !!g.more
			const items: { is: string; ids: string[] }[] = []
			const shown: string[] = []
			for (const g of groups) {
				items.push({ is: `head ${g.key}`, ids: [] })
				const rows = g.collapsed ? [] : g.rows
				shown.push(...rows)
				for (let i = 0; i < rows.length; i += wide) items.push({ is: 'row', ids: rows.slice(i, i + wide) })
				if (more(g)) items.push({ is: `more ${g.key}`, ids: [] })
			}
			const order = new GroupedOrder(groups, (g) => (more(g) ? 1 : 0), (rows) => Math.ceil(rows.length / wide))
			expect(order.count, `run ${run}`).toBe(items.length)
			items.forEach((it, i) => {
				const { k, j } = order.at(i)
				if (it.is === 'row') expect(groups[k].rows.slice(j * wide, (j + 1) * wide), `run ${run} item ${i}`).toEqual(it.ids)
				else expect(j < 0 ? `head ${groups[k].key}` : `more ${groups[k].key}`, `run ${run} item ${i}`).toBe(it.is)
			})
			if (wide === 1) shown.forEach((id, p) => expect(items[order.row(p)].ids, `run ${run} ${id}`).toEqual([id]))
		}
	})

	it('lists the items of another height than a row: the headings and the lines after the rows', () => {
		const odd = order.odd(40, () => 36)
		expect(odd.map(([i]) => every[i])).toEqual(every.filter((x) => x.startsWith('head') || x.startsWith('new')))
		expect(odd.map(([, h]) => h)).toEqual(every.filter((x) => !/^[a-d]\d/.test(x)).map((x) => (x.startsWith('head') ? 40 : 36)))
	})
})
