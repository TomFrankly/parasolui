import { describe, expect, it } from 'vitest'
import { changeBetween } from '../core/changes'
import { rowsBetween, RowsThen } from './rows-then'

type Row = { id: string; v: number }
let seed = 3
const rnd = (n: number) => ((seed = (seed * 16807) % 2147483647), seed % n)
const rowsOf = (n: number): Row[] => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, v: 0 }))

/** Changes a list as edits do, and says what changed between the two. */
function step(rows: readonly Row[], k: number) {
	const after = rows.slice()
	const some = 1 + rnd(3)
	const kind = rnd(5)
	for (let i = 0; i < some; i++) {
		const at = rnd(after.length + 1)
		if (kind === 0 && at < after.length) after[at] = { id: after[at].id, v: k }
		if (kind === 1) after.splice(at, 0, ...Array.from({ length: rnd(8) ? 1 : 1500 }, (_, j) => ({ id: `n${k}-${i}-${j}`, v: 0 })))
		if (kind === 2 && at < after.length) after.splice(at, rnd(6) ? 1 : 700)
		if (kind === 3 && at < after.length) after.splice(rnd(after.length), 0, ...after.splice(at, 1))
		if (kind === 4) after.push({ id: `e${k}-${i}`, v: 0 })
	}
	return { after, change: changeBetween(rows, after, (a, b) => a === b) }
}

describe('RowsThen', () => {
	it('is the rows it was made of, however many steps it shares runs with, and tells any two apart', () => {
		for (let round = 0; round < 12; round++) {
			let rows = rowsOf([0, 1, 40, 1024, 5000, 9000][round % 6])
			let then = RowsThen.of(rows)
			const steps = [{ rows, then }]
			for (let k = 1; k < 30; k++) {
				const { after, change } = step(rows, k)
				then = change ? then.with(change, after) : RowsThen.of(after)
				rows = after
				steps.push({ rows, then })
			}
			for (const s of steps) {
				expect(s.then.length).toBe(s.rows.length)
				const list = s.then.list()
				expect(list.length === s.rows.length && list.every((r, i) => r === s.rows[i])).toBe(true)
			}
			for (let k = 0; k < 40; k++) {
				const [a, b] = [steps[rnd(steps.length)], steps[rnd(steps.length)]]
				const c = rowsBetween(a.then, b.then)
				if (!c) continue
				// Taking out what went and putting in what came gives the other's ids, and `other` says which have another object.
				const left = a.rows.filter((_, i) => !c.gone.includes(i))
				for (const i of c.came) left.splice(i, 0, b.rows[i])
				expect(left.length === b.rows.length && left.every((r, i) => r.id === b.rows[i].id)).toBe(true)
				const came = new Set(c.came)
				expect(c.other).toEqual(b.rows.flatMap((r, i) => (!came.has(i) && left[i] !== r ? [i] : [])))
			}
		}
	})

	it('shares every run an edit doesn’t touch, and doesn’t end up in ever smaller runs', () => {
		let rows = rowsOf(100_000)
		let then = RowsThen.of(rows)
		const edited = rows.slice()
		edited[50_000] = { id: 'r50000', v: 1 }
		const next = then.with({ gone: [50_000], came: [50_000] }, edited)
		expect(next.runs.filter((run) => !then.runs.includes(run))).toHaveLength(1)
		expect(rowsBetween(then, next)).toEqual({ gone: [], came: [], other: [50_000] })
		for (let k = 0; k < 600; k++) {
			const at = (k * 7919) % rows.length
			const after = rows.toSpliced(at, 150)
			then = then.with({ gone: Array.from({ length: 150 }, (_, i) => at + i), came: [] }, after)
			rows = after
		}
		expect(then.list()).toEqual(rows)
		expect(then.runs.length).toBeLessThan(60)
	})

	it('lets go of rows by id, each shared run gone through once', () => {
		const rows = rowsOf(3000)
		const a = RowsThen.of(rows)
		const edited = rows.slice()
		edited[5] = { id: 'r5', v: 1 }
		const b = a.with({ gone: [5], came: [5] }, edited)
		const done = new Map()
		const [x, y] = [a, b].map((s) => s.without(new Set(['r2000', 'r5']), done))
		expect(x.list()).toEqual(rows.filter((r) => r.id !== 'r2000' && r.id !== 'r5'))
		expect(y.list()).toEqual(x.list())
		expect(done.size).toBe(4)
		expect(a.without(new Set(['nobody']), new Map())).toBe(a)
		const kept = a.without(new Set(['r7']), new Map(), (id) => ({ id, v: -1 })).list()
		expect(kept[7]).toEqual({ id: 'r7', v: -1 })
		expect(kept).toHaveLength(3000)
	})
})
