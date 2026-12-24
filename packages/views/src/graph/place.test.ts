// The graph view's placement: arrows from a ref field, columns by depth, saved places, and writing links.
import { describe, expect, it } from 'vitest'
import { depthsOf, edgesOf, keepEdges, placeAll, refIs, withLink, withoutLink, type Edge } from './place'
import { graphOf, makeView } from '../core/view'
import type { Field } from '../core/model'

const after: Record<string, string[]> = { one: [], two: ['mix:one'], three: ['two', 'one'], four: ['ghost'] }
const rows = ['one', 'two', 'three', 'four']

describe('graph placement', () => {
	it('matches refs with or without their kind', () => {
		expect(refIs('mix:one', 'one')).toBe(true)
		expect(refIs('one', 'one')).toBe(true)
		expect(refIs('mix:one', 'on')).toBe(false)
	})

	it('draws an arrow from each shown row a row names, once', () => {
		const edges = edgesOf(rows, (id) => after[id])
		expect(edges).toEqual([
			{ from: 'one', to: 'two' },
			{ from: 'two', to: 'three' },
			{ from: 'one', to: 'three' },
		])
	})

	it('finds the same arrows as a plain search through the rows, for odd ids and refs too', () => {
		let seed = 7
		const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n
		const names = ['a', 'b', 'k:a', 'k:b', ':a', 'a:', '', 'é', '🎨', 'constructor', '__proto__', 'x:y:z', 'y:z', 'c', 'd']
		const pick = () => names[rnd(names.length)]
		for (let run = 0; run < 2000; run++) {
			const ids = [...new Set(Array.from({ length: rnd(10) }, pick))]
			const refs = new Map(ids.map((id) => [id, Array.from({ length: rnd(5) }, pick)]))
			// Each ref, looked for from the first row on: the first row it names, never itself, once.
			const plain: Edge[] = []
			for (const to of ids)
				for (const ref of refs.get(to)!) {
					const from = ids.find((r) => refIs(ref, r))
					if (from && from !== to && !plain.some((e) => e.from === from && e.to === to)) plain.push({ from, to })
				}
			const edges = edgesOf(ids, (id) => refs.get(id)!)
			expect(edges, JSON.stringify([ids, [...refs]])).toEqual(plain)
			// Kept from last time: the same arrows, and the same objects where nothing changed.
			expect(keepEdges(edges, structuredClone(plain))).toBe(edges)
			const fewer = plain.filter((_, i) => i !== 1)
			const kept = keepEdges(edges, structuredClone(fewer))
			expect(kept).toEqual(fewer)
			expect(kept.every((e) => edges.includes(e))).toBe(true)
		}
	})

	it('puts each row one column past the deepest row before it, and survives a loop', () => {
		const d = depthsOf(rows, edgesOf(rows, (id) => after[id]))
		expect([...d.entries()]).toEqual([['one', 0], ['two', 1], ['three', 2], ['four', 0]])
		const loop = depthsOf(['a', 'b'], [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }])
		expect(Math.max(loop.get('a')!, loop.get('b')!)).toBeLessThanOrEqual(2)
	})

	it('stacks a column in order and keeps a saved place', () => {
		const edges = edgesOf(rows, (id) => after[id])
		const p = placeAll(rows, edges, { card: 200, colGap: 60, gap: 10, heightOf: () => 50, saved: { three: { x: 5, y: 900 } } })
		expect(p.at.get('one')).toEqual({ x: 0, y: 0 })
		expect(p.at.get('four')).toEqual({ x: 0, y: 60 })
		expect(p.at.get('two')).toEqual({ x: 260, y: 0 })
		expect(p.at.get('three')).toEqual({ x: 5, y: 900 })
		expect(p.height).toBe(950)
	})

	it('adds and removes links the way the field holds them', () => {
		const many: Field = { id: 'after', name: 'After', type: 'ref', many: true, refKinds: ['mix'] }
		const one: Field = { id: 'parent', name: 'Parent', type: 'ref' }
		expect(withLink(many, ['mix:one'], 'two')).toEqual(['mix:one', 'mix:two'])
		expect(withLink(many, ['mix:one'], 'one')).toBeNull()
		expect(withLink(one, 'a', 'b')).toBe('b')
		expect(withoutLink(many, ['mix:one', 'two'], 'one')).toEqual(['two'])
		expect(withoutLink(one, 'b', 'b')).toBeNull()
	})

	it('reads its settings: the first ref field unless one is picked', () => {
		const fields: Field[] = [
			{ id: 'name', name: 'Name', type: 'text', primary: true },
			{ id: 'after', name: 'After', type: 'ref', many: true },
			{ id: 'owner', name: 'Owner', type: 'ref' },
		]
		const view = makeView(fields, { kind: 'graph' })
		expect(graphOf(view, fields).field?.id).toBe('after')
		view.graph = { field: 'owner' }
		expect(graphOf(view, fields).field?.id).toBe('owner')
		view.graph = { field: 'gone' }
		expect(graphOf(view, fields).field?.id).toBe('after')
	})
})
