import { describe, expect, it } from 'vitest'
import { listed, mostly, RowOffsets, type Above, type Settled } from './row-offsets'

/** Where each item starts, added up one by one: each measured height, else what its estimate settled at. */
function plain(est: number[], keys: string[], heights: Map<string, number>, settled: Settled, above: Above | null) {
	const sums = new Map<number, { sum: number; count: number }>()
	keys.forEach((k, i) => {
		const m = heights.get(k)
		if (m === undefined) return
		const s = sums.get(est[i]) ?? { sum: 0, count: 0 }
		sums.set(est[i], { sum: s.sum + m, count: s.count + 1 })
	})
	for (const [e, { sum, count }] of sums) {
		const was = settled.get(e)
		if (!was || count >= was.count * 2 || count * 2 < was.count) settled.set(e, { avg: sum / count, count })
	}
	const off = [0]
	// An unmeasured item's height is looked up at each new estimate and at the held item, so with that one measured the last goes on.
	let e = NaN
	let guess = 0
	keys.forEach((k, i) => {
		const m = heights.get(k)
		if (m === undefined && (est[i] !== e || i === above?.index)) (e = est[i]), (guess = (above && i < above.index ? above.avg.get(e) : undefined) ?? settled.get(e)?.avg ?? e)
		off.push(off[i] + (m ?? guess))
	})
	return off
}

describe('RowOffsets', () => {
	it('places items where adding every height up does, through measures, holds and other lists', () => {
		let seed = 3
		const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
		for (let run = 0; run < 120; run++) {
			// Lists either side of a block's end, of rows and headings; whole heights, sixty-fourths of a pixel, or any.
			const height = [() => 20 + rnd(40), () => 20 + rnd(4000) / 64, () => 20 + rnd(1000) / 7][run % 3]
			const all = Array.from({ length: [0, 1, 255, 256, 257, 700, 1500][rnd(7)] }, (_, i) => `k${i}`)
			const every = [9, 9, 100, 1e9][rnd(4)]
			const estOf = (k: string) => (Number(k.slice(1)) % every ? 34 : 40)
			const heights = new Map<string, number>()
			const [mine, theirs]: Settled[] = [new Map(), new Map()]
			let keys = all
			let above: Above | null = null
			let est = keys.map(estOf)
			// The same heights said two ways: one an item, or the few that differ.
			const said = () => (run % 2 ? listed(Float64Array.from(est)) : mostly(est.length, 34, est.flatMap((e, i): [number, number][] => (e === 34 ? [] : [[i, e]]))))
			const make = () => new RowOffsets(said(), (i) => keys[i], (k) => keys.indexOf(k), heights, mine, above)
			let at = make()
			for (let step = 0; step < 12; step++) {
				const changed = new Set<string>()
				const from = rnd(all.length || 1)
				for (const k of rnd(6) ? all.slice(from, from + rnd(60)) : []) {
					changed.add(k)
					heights.set(k, height())
				}
				const what = rnd(6)
				if (what === 0) above = null
				else if (what < 4) above = { index: rnd(keys.length + 1), avg: above && rnd(3) ? above.avg : new Map([...mine].map(([e, { avg }]) => [e, avg + rnd(2)])) }
				if (what === 5) {
					// Some of the rows are filtered out, and measured ones with them.
					keys = all.filter(() => rnd(4))
					est = keys.map(estOf)
					above = null
					at = make()
				} else at.update(changed, above)
				const want = plain(est, keys, heights, theirs, above)
				expect([...mine].map(([e, s]) => [e, s.count])).toEqual([...theirs].map(([e, s]) => [e, s.count]))
				for (let i = 0; i <= keys.length; i++) if (Math.abs(at.off(i) - want[i]) > 1e-6) expect(at.off(i), `run ${run} step ${step} item ${i}`).toBe(want[i])
				const own = want.map((_, i) => at.off(i))
				for (const y of [-1, 0, own.at(-1)! - 1, own.at(-1)!, own.at(-1)! + 1, NaN, own[256] ?? 5, ...Array.from({ length: 20 }, () => rnd(Math.ceil(own.at(-1)!) + 1))]) {
					const past = own.findIndex((o) => o > y)
					expect(at.find(y), `run ${run} step ${step} find ${y}`).toBe(Number.isNaN(y) ? 0 : past < 0 ? own.length : past)
				}
			}
		}
	})

	it('adds up only the blocks a measure touches', () => {
		const n = 100_000
		let asked = 0
		const heights = new Map<string, number>()
		const even = mostly(n, 34)
		const at = new RowOffsets({ ...even, of: (i) => (asked++, even.of(i)) }, (i) => `k${i}`, (k) => Number(k.slice(1)), heights, new Map([[34, { avg: 34, count: 1 }]]), null)
		// Laying the list out asks once a block, not once a row.
		expect(asked).toBe(Math.ceil(n / 256))
		heights.set('k5000', 60)
		asked = 0
		at.update(['k5000'], null)
		expect(at.off(5000)).toBe(5000 * 34)
		expect(at.off(n)).toBe(n * 34 + 26)
		expect(asked).toBeLessThan(5)
	})

	it('says where a run of one height ends, however the heights are said', () => {
		let seed = 11
		const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
		for (let run = 0; run < 400; run++) {
			const est = Array.from({ length: rnd(40) }, () => [34, 34, 34, 40, 50][rnd(5)])
			// The odd ones may say the ordinary height, or be past the end.
			const odd = [...est.flatMap((e, i): [number, number][] => (e === 34 && rnd(4) ? [] : [[i, e]])), [est.length + rnd(3), 40] as [number, number]]
			const ways = [listed(Float64Array.from(est)), mostly(est.length, 34, odd)]
			for (let i = 0; i < est.length; i++) {
				const after = est.findIndex((e, j) => j > i && e !== est[i])
				for (const way of ways) {
					expect(way.of(i)).toBe(est[i])
					expect(way.next(i), `run ${run} item ${i}`).toBe(after < 0 ? est.length : after)
				}
			}
		}
	})
})
