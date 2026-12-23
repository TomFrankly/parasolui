// The group heading held under the table's header while its rows scroll past, pushed up
// by the next one, and let go when its own heading shows.
import { describe, expect, it } from 'vitest'
import { drawnIn, stuckGroup as stuckIn } from './stuck-group'

type Drawn = { key: string; head: boolean; top: number; bottom: number }
let measured = 0
/** The elements of these, as the table draws them, among gaps. */
function elements(list: Drawn[]) {
	const box = document.createElement('div')
	for (const d of list) {
		const el = box.appendChild(document.createElement('div'))
		if (d.head) el.dataset.groupHead = d.key
		else (el.dataset.rowId = 'r'), (el.dataset.group = d.key)
		el.getBoundingClientRect = () => (measured++, d as unknown as DOMRect)
		box.appendChild(document.createElement('div')).className = 'dv-gap'
	}
	return drawnIn(box)
}
const stuckGroup = (list: Drawn[], line: number, h: number) => stuckIn(elements(list), line, h)

const head = (key: string, top: number): Drawn => ({ key, head: true, top, bottom: top + 40 })
const row = (key: string, top: number): Drawn => ({ key, head: false, top, bottom: top + 30 })

describe('stuckGroup', () => {
	it('holds nothing while the first heading shows whole', () => {
		expect(stuckGroup([head('a', 36), row('a', 76)], 36, 40)).toBeNull()
	})
	it("holds the group whose rows cross the header's edge, even when its heading isn't drawn", () => {
		expect(stuckGroup([row('a', 20), row('a', 50), head('b', 300)], 36, 40)).toEqual({ key: 'a', shift: 0 })
	})
	it('holds a heading half under the header', () => {
		expect(stuckGroup([head('a', 20), row('a', 60)], 36, 40)?.key).toBe('a')
	})
	it('the next heading pushes the held one up', () => {
		expect(stuckGroup([row('a', 10), head('b', 56)], 36, 40)).toEqual({ key: 'a', shift: -20 })
	})
	it('holds nothing when nothing crosses the edge', () => {
		expect(stuckGroup([row('a', -100)], 36, 40)).toBeNull()
	})
	it('says what measuring everything drawn does, in any order rows are mid-move, from fewer', () => {
		let seed = 5
		const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
		measured = 0
		let all = 0
		for (let run = 0; run < 2000; run++) {
			const list = Array.from({ length: rnd(40) }, (): Drawn => (rnd(5) ? row : head)(['a', 'b', '', 'c'][rnd(4)], 0))
			let y = -rnd(600)
			for (const d of list) (d.top = y + (rnd(9) ? 0 : rnd(300) - 150)), (d.bottom = d.top + (d.head ? 40 : 30)), (y += d.head ? 40 : 30)
			// The first of the drawn past the line, and the first heading of another group after it.
			const line = rnd(80)
			const at = list.find((d) => d.bottom > line)
			const next = at && list.find((d) => d.head && d.key !== at.key && d.top > line)
			const want = !at || (at.head && at.top >= line - 0.5) ? null : { key: at.key, shift: next ? Math.min(0, next.top - line - 40) : 0 }
			expect(stuckGroup(list, line, 40)).toEqual(want)
			all += list.length
		}
		expect(measured).toBeLessThan(all)
	})
})
