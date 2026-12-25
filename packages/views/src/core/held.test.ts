/** What a value held (./held), against its JSON: random values changed in place at random. */
import { describe, expect, it } from 'vitest'
import { heldIn, holdsStill } from './held'

describe('what a value held', () => {
	it('is told from what it holds now', () => {
		let seed = 5
		const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)
		const made = (deep: number): unknown => [
			() => ['', 'a', 'list', '2', 'k0'][rnd(5)],
			() => rnd(3),
			() => [null, true, false][rnd(3)],
			() => Array.from({ length: rnd(4) }, () => made(deep + 1)),
			() => Object.fromEntries(Array.from({ length: rnd(4) }, () => [`k${rnd(4)}`, made(deep + 1)])),
		][rnd(deep > 3 ? 3 : 5)]()
		/** Changes one thing somewhere in it, or nothing. */
		const change = (v: unknown): void => {
			if (typeof v !== 'object' || v === null) return
			const o = v as Record<string, unknown>
			const keys = Object.keys(o)
			const key = keys[rnd(keys.length || 1)]
			if (key !== undefined && typeof o[key] === 'object' && rnd(3)) return change(o[key])
			if (Array.isArray(v)) [() => v.push(made(3)), () => v.pop(), () => v.reverse(), () => {}][rnd(4)]()
			else if (key !== undefined) [() => (o[key] = made(2)), () => delete o[key], () => {}][rnd(3)]()
		}
		let changed = 0
		for (let k = 0; k < 4000; k++) {
			const v = made(0)
			const [was, held] = [JSON.stringify(v), heldIn(v)]
			expect(held === undefined).toBe(typeof v !== 'object' || v === null)
			expect(holdsStill(v, held)).toBe(true)
			if (held === undefined) continue
			change(v)
			const now = JSON.stringify(v)
			if (now !== was) changed++
			expect(holdsStill(v, held), `${was} to ${now}`).toBe(now === was)
		}
		expect(changed).toBeGreaterThan(500)
	})

	it('shares its text, and isn’t kept for a value of many parts, one around itself or a class’s own', () => {
		const text = 'x'.repeat(1e5)
		expect(heldIn({ rich: [[{ text }]] })).toContain(text)
		const many = Array.from({ length: 500 }, (_, i) => i)
		const round: unknown[] = []
		round.push(round)
		for (const v of [many, { a: many }, round, [new Date(0)], { at: new Date(0) }]) {
			expect(heldIn(v)).toBe(null)
			expect(holdsStill(v, null)).toBe(false)
		}
	})
})
