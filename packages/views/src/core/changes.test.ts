// What changed between two lists (core/changes), told as places taken out and put in, against lists
// made the plain way: carrying a list over a change, or several joined, gives the list itself.
import { describe, expect, it } from 'vitest'
import { both, carryInts, carryList, changeBetween, changed, changeSince, inPlace, placesAfter, versionOf, type Change } from './changes'

let seed = 5
const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)
let next = 0

/** A list a few steps on: items taken out, put in, moved, or replaced. */
function step(list: number[]): number[] {
	const out = [...list]
	for (let k = 0; k <= rnd(3); k++) {
		const i = rnd(out.length + 1)
		const what = rnd(5)
		if (what === 0) out.splice(i, 1 + rnd(3))
		else if (what === 1) out.splice(i, 0, ...Array.from({ length: 1 + rnd(3) }, () => ++next))
		else if (what === 2) out.splice(rnd(out.length + 1), 0, ...out.splice(i, 1 + rnd(4)))
		else if (what === 3 && i < out.length) out[i] = ++next
	}
	return out
}
const same = (a: number, b: number) => a === b
const holds = (before: number[], after: number[], c: Change) => {
	expect(carryList(before, c, after.length, (i) => after[i])).toEqual(after)
	expect([...carryInts(Int32Array.from(before), c, after.length, (i) => after[i])]).toEqual(after)
	const to = placesAfter(c, before.length, after.length)
	const kept = before.filter((_, i) => to[i] >= 0)
	expect(kept).toEqual(after.filter((_, i) => !c.came.includes(i)))
	before.forEach((x, i) => expect(to[i] < 0 ? c.gone.includes(i) : after[to[i]] === x).toBe(true))
	for (const list of [c.gone, c.came]) expect(list).toEqual([...new Set(list)].sort((a, b) => a - b))
}

describe('changes', () => {
	it('tells what changed between two lists, and carries one to the other', () => {
		for (let n = 0; n < 400; n++) {
			const a = Array.from({ length: rnd(30) }, () => ++next)
			const b = step(a)
			holds(a, b, changeBetween(a, b, same)!)
		}
	})

	it('joins changes made one after another', () => {
		for (let n = 0; n < 400; n++) {
			const a = Array.from({ length: rnd(30) }, () => ++next)
			const b = step(a)
			const c = step(b)
			holds(a, c, both(changeBetween(a, b, same)!, changeBetween(b, c, same)!))
			// Back where it was, by another way.
			holds(a, a, both(changeBetween(a, b, same)!, changeBetween(b, a, same)!))
		}
	})

	it('says nothing of two lists with little in common, or further apart than it keeps', () => {
		const a = Array.from({ length: 2000 }, (_, i) => i)
		expect(changeBetween(a, [...a].reverse(), same)).toBeNull()
		expect(changeBetween(a, a.map((x) => x + 5000), same)).toBeNull()
		const lists = [a]
		for (let k = 0; k < 60; k++) lists.push(changed(lists[k], lists[k].with(k, -k), { gone: [k], came: [k] }))
		const since = (k: number) => changeSince(versionOf(lists[k]), versionOf(lists[60]))
		expect(since(60)).toEqual({ gone: [], came: [] })
		expect(since(57)).toEqual({ gone: [57, 58, 59], came: [57, 58, 59] })
		expect(inPlace(since(57)!)).toBe(true)
		expect(since(40)).not.toBeNull()
		expect(since(10)).toBeNull()
	})
})
