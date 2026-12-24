// Two changes of one thing put together: both stay where they touch different parts, and one is never dropped without saying so.
import { describe, expect, it } from 'vitest'
import { mergeDoc, mergeList, mergeValue } from './merge-values'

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
