// Two changes of one thing put together: both stay where they touch different parts, and one is never dropped without saying so.
import { describe, expect, it } from 'vitest'
import { keepSame, mergeDoc, mergeList, mergeValue } from './merge-values'

const p = (text: string, id?: string) => ({ type: 'paragraph', ...(id ? { attrs: { id } } : {}), content: [{ type: 'text', text }] })
const page = (...content: object[]) => ({ type: 'doc', content })
const words = (d: unknown) => (d as { content: ReturnType<typeof p>[] }).content.map((b) => b.content[0].text)

describe('mergeValue', () => {
	it('takes each side’s keys, deep, and mine where both changed one', () => {
		expect(mergeValue({ a: 1, b: { x: 1, y: 1 }, c: 1 }, { a: 2, b: { x: 2, y: 1 }, c: 1 }, { a: 3, b: { x: 1, y: 2 }, c: 1, d: 4 })).toEqual({ a: 2, b: { x: 2, y: 2 }, c: 1, d: 4 })
	})
	it('drops what one took away, unless the other changed it', () => {
		expect(mergeValue({ a: 1, b: 1 }, { b: 1 }, { a: 1, b: 2 })).toEqual({ b: 2 })
		expect(mergeValue({ a: 1 }, {}, { a: 2 })).toEqual({ a: 2 })
	})
	it('keeps keys named like an object’s own', () => {
		const merged = mergeValue({}, JSON.parse('{"__proto__":1}'), { constructor: 2 }) as object
		expect(Object.keys(merged).sort()).toEqual(['__proto__', 'constructor'])
	})
	it('lists: what each added stays, what either removed goes', () => {
		expect(mergeValue(['a', 'b', 'c'], ['a', 'b', 'c', 'mine'], ['theirs', 'a', 'c'])).toEqual(['theirs', 'a', 'c', 'mine'])
	})
})

describe('mergeList', () => {
	it('merges the items both hold by id, in the order of the one that moved them', () => {
		const base = [{ id: 'a', n: 1 }, { id: 'b', n: 1 }, { id: 'c', n: 1 }]
		const mine = [{ id: 'a', n: 2 }, { id: 'b', n: 1 }, { id: 'c', n: 1 }, { id: 'd', n: 1 }]
		const theirs = [{ id: 'c', n: 1 }, { id: 'b', n: 3 }, { id: 'a', n: 1 }]
		expect(mergeList(base, mine, theirs)).toEqual([{ id: 'c', n: 1 }, { id: 'd', n: 1 }, { id: 'b', n: 3 }, { id: 'a', n: 2 }])
	})
	it('puts what one added after what it follows there, for any two lists', () => {
		type Item = { id: string; n: number }
		/** The same, item by item: what both have or one keeps, then each other one after the last one placed. */
		const plainly = (base: Item[], mine: Item[], theirs: Item[]): Item[] => {
			if ([mine, theirs].some((l) => new Set(l.map((v) => v.id)).size < l.length)) return mine
			const at = (l: Item[], id: string) => l.findLast((v) => v.id === id)
			const stays = (id: string) => {
				const [b, m, t] = [base, mine, theirs].map((l) => at(l, id))
				return (m && t) || !b || (m ?? t)!.n !== b.n
			}
			const ids = [...new Set(base.map((v) => v.id))]
			const inOrder = (l: Item[]) => l.filter((v) => ids.includes(v.id)).map((v) => v.id).join() === ids.filter((id) => at(l, id)).join()
			const [lead, other] = !inOrder(theirs) && inOrder(mine) ? [theirs, mine] : [mine, theirs]
			const out = lead.map((v) => v.id).filter(stays)
			let after = -1
			for (const { id } of other)
				if (out.includes(id)) after = out.indexOf(id)
				else if (stays(id)) out.splice(++after, 0, id)
			return out.map((id) => {
				const [b, m, t] = [base, mine, theirs].map((l) => at(l, id))
				return m && t ? { id, n: m.n !== t.n && m.n === b?.n ? t.n : m.n } : (m ?? t)!
			})
		}
		let seed = 7
		const r = (n: number) => (seed = (seed * 48271) % 2147483647) % n
		for (let i = 0; i < 3000; i++) {
			const base = Array.from({ length: r(9) }, (_, k) => ({ id: `${r(12) ? k : r(9)}`, n: r(2) }))
			const change = () => {
				let list = base.map((v) => (r(4) ? v : { id: v.id, n: r(4) }))
				if (!r(3)) list = list.filter(() => r(4))
				for (let k = r(4); k > 0; k--) list.splice(r(list.length + 1), 0, { id: `${r(3) ? `new${r(8)}` : r(9)}`, n: r(3) })
				if (!r(3) && list.length) list.splice(r(list.length), 0, ...list.splice(r(list.length), 1 + r(2)))
				return list
			}
			const [mine, theirs] = [change(), change()]
			expect(mergeList(base, mine, theirs), JSON.stringify([base, mine, theirs])).toEqual(plainly(base, mine, theirs))
		}
	})
	it('takes in a long list in one go', () => {
		const list = Array.from({ length: 60_000 }, (_, n) => ({ id: `r${n}`, n }))
		const theirs = [...list, ...list.map((v) => ({ ...v, id: `new ${v.id}` }))]
		const start = performance.now()
		expect(mergeList(list, list.slice(1), theirs)).toHaveLength(119_999)
		// (Looking each one up in the list is 5 billion steps.)
		expect(performance.now() - start).toBeLessThan(2000)
	})
})

for (const ids of [false, true])
	describe(`mergeDoc, blocks ${ids ? 'with ids' : 'without ids'}`, () => {
		const b = (text: string, id: string) => p(text, ids ? id : undefined)
		const base = page(b('One', '1'), b('Two', '2'), b('Three', '3'))
		it('takes both when they changed different blocks, next to each other too', () => {
			const { doc, conflict } = mergeDoc(base, page(b('One', '1'), b('Two!', '2'), b('Three', '3')), page(b('One, longer', '1'), b('Two', '2'), b('Three', '3')))
			expect(words(doc)).toEqual(['One, longer', 'Two!', 'Three'])
			expect(conflict).toBe(false)
		})
		it('keeps blocks added and drops blocks removed on either side', () => {
			const { doc, conflict } = mergeDoc(base, page(b('One', '1'), b('Two', '2'), b('Three', '3'), b('Mine', '4')), page(b('Theirs', '5'), b('One', '1'), b('Three', '3')))
			expect(words(doc)).toEqual(['Theirs', 'One', 'Three', 'Mine'])
			expect(conflict).toBe(false)
		})
		it('keeps mine and says so when both changed one block', () => {
			const { doc, conflict } = mergeDoc(base, page(b('One mine', '1'), b('Two', '2'), b('Three', '3')), page(b('One theirs', '1'), b('Two', '2'), b('Three.', '3')))
			expect(words(doc)).toEqual(['One mine', 'Two', 'Three.'])
			expect(conflict).toBe(true)
		})
	})

it('mergeDoc takes text line by line', () => {
	expect(mergeDoc('a\nb\nc', 'a\nb\nc!', 'a?\nb\nc')).toEqual({ doc: 'a?\nb\nc!', conflict: false })
})
it('mergeDoc: a block one deleted while the other wrote in it stays', () => {
	const base = page(p('One', '1'), p('Two', '2'))
	expect(words(mergeDoc(base, page(p('One', '1')), page(p('One', '1'), p('Two, longer', '2'))).doc)).toEqual(['One', 'Two, longer'])
	expect(words(mergeDoc(base, page(p('One', '1'), p('Two!', '2')), page(p('One', '1'))).doc)).toEqual(['One', 'Two!'])
})

describe('keepSame', () => {
	type Row = { id: string; name: unknown; tags?: unknown[] }
	const idOf = (r: Row) => r.id

	it('is the list it was when nothing differs, and only what changed is new', () => {
		const was: Row[] = [{ id: 'a', name: 'A', tags: ['x'] }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]
		const again = () => structuredClone(was)
		expect(keepSame(was, again(), idOf)).toBe(was)
		const now = again()
		now[1]!.name = 'B!'
		const got = keepSame(was, now, idOf)
		expect(got.map((r, i) => r === was[i])).toEqual([true, false, true])
		expect(got[1]).toBe(now[1])
		// Moved, added and taken away.
		expect(keepSame(was, [{ id: 'new', name: '' }, ...again().slice(1).reverse()], idOf).slice(1)).toEqual([was[2], was[1]])
		expect(keepSame(was, again().slice(1), idOf)[0]).toBe(was[1])
		expect(keepSame([], [], idOf)).toEqual([])
	})

	it('tells apart what only looks alike', () => {
		class Money {
			constructor(public n: number) {}
		}
		const pairs: [unknown, unknown, boolean][] = [
			[new Date(5), new Date(5), true],
			[new Date(5), new Date(6), false],
			[new Date(NaN), new Date(NaN), true],
			[NaN, NaN, true],
			[0, -0, false],
			[null, undefined, false],
			[[], {}, false],
			[[1], [1, undefined], false],
			['1', 1, false],
			[new Map([[1, 2]]), new Map([[1, 2]]), false],
			[new Money(1), new Money(1), false],
			[{ a: undefined }, {}, false],
			[{ a: 1, b: [{ c: 2 }] }, { b: [{ c: 2 }], a: 1 }, true],
		]
		for (const [a, b, alike] of pairs) {
			const was = [{ id: 'x', name: a }]
			expect(keepSame(was, [{ id: 'x', name: b }], idOf) === was, `${String(a)} and ${String(b)}`).toBe(alike)
		}
		// The app's own way to tell.
		const was = [{ id: 'x', name: new Money(1) }]
		expect(keepSame(was, [{ id: 'x', name: new Money(1) }], idOf, (a, b) => (a.name as Money).n === (b.name as Money).n)).toBe(was)
	})

	it('gives the new list exactly, whatever was done to it (seeded), and one old object at most once', () => {
		let seed = 5
		const r = (n: number) => (seed = (seed * 1664525 + 1013904223) >>> 0) % n
		const names = ['', 'é', 'e\u0301', '👩‍💻', 0, null, 'long '.repeat(50)]
		const row = (id: string): Row => ({ id, name: names[r(names.length)], ...(r(2) ? { tags: Array.from({ length: r(3) }, () => r(2)) } : {}) })
		let was: Row[] = []
		for (let i = 0; i < 3000; i++) {
			let now = structuredClone(was)
			for (let k = r(4); k > 0; k--) {
				const at = r(now.length + 1)
				const what = r(7)
				// The same id twice now and then.
				if (what < 2) now.splice(at, 0, row(r(10) ? `n${i}` : `n${r(i + 1)}`))
				else if (what === 2) now.splice(at, 1 + r(3))
				else if (what === 3 && now[at]) now[at] = row(now[at].id)
				else if (what === 4) now.reverse()
				else if (what === 5) now.push(...now.splice(0, r(4)))
				else if (r(20) === 0) now = []
			}
			const got = keepSame(was, now, idOf)
			expect(got).toEqual(now)
			expect(new Set(got).size).toBe(now.length)
			if (new Set(was.map(idOf)).size === was.length && new Set(now.map(idOf)).size === now.length) {
				const before = new Map(was.map((w) => [w.id, w]))
				const right = now.map((n) => (JSON.stringify(before.get(n.id)) === JSON.stringify(n) ? before.get(n.id) : n))
				expect(got.every((g, at) => g === right[at])).toBe(true)
				expect(got === was).toBe(was.length === now.length && right.every((g, at) => g === was[at]))
			}
			was = got
		}
	})
})
