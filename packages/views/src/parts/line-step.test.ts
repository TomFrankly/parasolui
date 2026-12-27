// columnStep and gridStep against lineStep over the same lines, made whole: seeded groups, folded
// ones empty, a row in two of them, and ids on no line.
import { describe, expect, it } from 'vitest'
import { columnStep, gridStep, lineStep } from './line-step'

const placeIn = (ids: readonly string[], id: string) => ids.indexOf(id)

describe('steps over long lines', () => {
	it('goes where lineStep goes', () => {
		let seed = 11
		const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
		for (let run = 0; run < 3000; run++) {
			const pool = Array.from({ length: 1 + rnd(30) }, (_, i) => `r${i}`)
			const groups = Array.from({ length: rnd(6) }, () => (rnd(4) ? pool.filter(() => rnd(3) > 0) : []))
			const cols = 1 + rnd(6)
			const lines = groups.flatMap((ids) => Array.from({ length: Math.ceil(ids.length / cols) }, (_, i) => ids.slice(i * cols, (i + 1) * cols)))
			for (const from of [...pool, 'nowhere'])
				for (const by of [1, -1] as const) {
					expect(gridStep(groups, cols, from, by, placeIn), `${JSON.stringify(groups)} ${cols} ${from} ${by}`).toBe(lineStep(lines, from, by))
					expect(columnStep(groups, from, by, placeIn), `${JSON.stringify(groups)} ${from} ${by}`).toBe(lineStep(groups, from, by))
				}
		}
	})
})
