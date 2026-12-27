// What an app's own source hands out is its own object until something in it changes; then a copy.
import { describe, expect, it } from 'vitest'
import { inPlace } from './in-place'

class Editor {
	#own = 'kept'
	name = 'mine'
	get own() {
		return this.#own
	}
}

describe('an object changed in place', () => {
	it('is itself until it changes, then a copy, the same one until it changes again', () => {
		const look = inPlace()
		const tags = ['a']
		expect(look(tags)).toBe(tags)
		expect(look(tags)).toBe(tags)
		tags.push('b')
		const now = look(tags)
		expect(now).not.toBe(tags)
		expect(now).toEqual(['a', 'b'])
		expect(look(tags)).toBe(now)
		tags[0] = 'c'
		expect(look(tags)).toEqual(['c', 'b'])
		// What was handed out before still says what it did.
		expect(now).toEqual(['a', 'b'])
		tags.length = 1
		expect(look(tags)).toEqual(['c'])
	})

	it('copies only what’s on the way to the change', () => {
		const look = inPlace()
		const field = { name: 'Kind', options: [{ id: 'x', label: 'Ex' }, { id: 'y', label: 'Why' }], unit: { at: 'end' } }
		look(field)
		const [x, y] = field.options
		y.label = 'Wye'
		const now = look(field)
		expect(now).toEqual({ name: 'Kind', options: [{ id: 'x', label: 'Ex' }, { id: 'y', label: 'Wye' }], unit: { at: 'end' } })
		expect([now === field, now.options === field.options, now.options[1] === y]).toEqual([false, false, false])
		expect([now.options[0] === x, now.unit === field.unit]).toEqual([true, true])
	})

	it('sees a key added, taken away or renamed, and one set to undefined', () => {
		const look = inPlace()
		const o: Record<string, unknown> = { a: 1, b: 2 }
		look(o)
		const changes: (() => void)[] = [() => void (o.c = 3), () => void delete o.a, () => void (o.b = undefined), () => void delete o.b]
		for (const change of changes) {
			const before = look(o)
			change()
			const now = look(o)
			expect(now).not.toBe(before)
			expect(Object.entries(now)).toEqual(Object.entries(o))
			expect(look(o)).toBe(now)
		}
	})

	it('keeps by which one it is what a copy would break', () => {
		const look = inPlace()
		const kept = { file: new File(['x'], 'x.txt'), blob: new Blob(['x']), run: () => 1, map: new Map([[1, 2]]), editor: new Editor(), big: 10n, not: NaN, gone: undefined as unknown, sign: Symbol('s') }
		const around = { deep: { list: [kept.file, undefined, NaN, kept.run] as unknown[], ...kept }, n: 1 }
		expect(look(around)).toBe(around)
		around.n = 2
		const now = look(around)
		expect(now.deep).toBe(around.deep)
		around.deep.list.push(kept.editor)
		const { list, ...rest } = look(around).deep
		expect(list.map((v, i) => Object.is(v, around.deep.list[i]))).toEqual([true, true, true, true, true])
		for (const [k, v] of Object.entries(kept)) expect(Object.is(rest[k as keyof typeof rest], v), k).toBe(true)
		expect(rest.editor.own).toBe('kept')
	})

	it('sees another function, component or file in its place, and a date by its time', () => {
		const look = inPlace()
		const at = new Date(0)
		const o = { at, run: () => 1, file: new File([''], 'a') }
		look(o)
		const run = () => 2
		o.run = run
		expect(look(o).run).toBe(run)
		const file = new File([''], 'b')
		o.file = file
		expect(look(o).file).toBe(file)
		const same = look(o)
		at.setTime(86_400_000)
		const now = look(o)
		expect(now).not.toBe(same)
		expect(now.at).toEqual(new Date(86_400_000))
		expect(now.at).toBeInstanceOf(Date)
		at.setTime(NaN)
		expect(look(o).at.getTime()).toBeNaN()
		expect(look(o)).toBe(look(o))
	})

	it('keeps having no prototype, and symbols', () => {
		const look = inPlace()
		const tag = Symbol('tag')
		const o = Object.assign(Object.create(null), { a: 1, [tag]: 'x' })
		look(o)
		o.a = 2
		const now = look(o)
		expect(Object.getPrototypeOf(now)).toBeNull()
		expect([now.a, now[tag]]).toEqual([2, 'x'])
	})

	it('hands back a class’s instance itself, whatever changed in it', () => {
		const look = inPlace()
		const e = new Editor()
		look(e)
		e.name = 'yours'
		expect(look(e)).toBe(e)
	})

	it('comes back from an object that holds itself, and from one very deep', () => {
		const look = inPlace()
		type Ring = { name: string; self?: Ring; all: Ring[] }
		const ring: Ring = { name: 'a', all: [] }
		ring.self = ring
		ring.all.push(ring)
		expect(look(ring)).toBe(ring)
		ring.name = 'b'
		const now = look(ring)
		expect([now === ring, now.name, now.self!.name]).toEqual([false, 'b', 'b'])
		expect(look(ring)).toBe(now)
		let deep: unknown = 'end'
		for (let i = 0; i < 100_000; i++) deep = [deep]
		expect(look(deep)).toBe(deep)
	})

	it('hands on a changed object when what’s around it is new each time', () => {
		const look = inPlace()
		const value = ['a']
		const cell = () => look({ value, origin: 'typed' }).value
		const first = cell()
		expect(first).toBe(value)
		value.push('b')
		const now = cell()
		expect(now).not.toBe(first)
		expect(cell()).toBe(now)
	})

	it('says what the object says, over random changes', () => {
		let seed = 11
		const rnd = (n: number) => ((seed = (seed * 16807) % 2147483647), seed % n)
		const make = (d: number): unknown => (d > 3 || rnd(3) === 0 ? [null, rnd(5), 'x', NaN, undefined, -0][rnd(6)] : rnd(2) ? Array.from({ length: rnd(4) }, () => make(d + 1)) : Object.fromEntries(Array.from({ length: rnd(4) }, (_, i) => [`k${i}`, make(d + 1)])))
		const change = (o: any): boolean => {
			if (typeof o !== 'object' || o === null) return false
			const keys = Object.keys(o)
			if (keys.length && rnd(2) && change(o[keys[rnd(keys.length)]])) return true
			if (Array.isArray(o)) rnd(2) ? o.push(make(3)) : o.splice(rnd(o.length + 1), 1)
			else if (rnd(2) && keys.length) delete o[keys[0]]
			else o[`k${rnd(5)}`] = make(2)
			return true
		}
		// Which object was where when it was handed out, and what it said then.
		type Seen = { it: unknown; said: unknown; in: Record<string, Seen> }
		const seen = (it: any): Seen => ({ it, said: structuredClone(it), in: typeof it === 'object' && it ? Object.fromEntries(Object.keys(it).map((k) => [k, seen(it[k])])) : {} })
		// An object that's there again says what it said: one that says something else is another, all the way in.
		const renewed = (now: any, was: Seen | undefined) => {
			if (typeof now !== 'object' || now === null || !was) return
			if (now === was.it) return expect(now).toStrictEqual(was.said)
			for (const k of Object.keys(now)) renewed(now[k], was.in[k])
		}
		for (let r = 0; r < 200; r++) {
			const look = inPlace()
			const o = [make(0), { at: make(1) }]
			let before = seen(look(o))
			for (let k = 0; k < 20; k++) {
				if (rnd(3)) change(o)
				const now = look(o)
				expect(now).toStrictEqual(o)
				renewed(now, before)
				before = seen(now)
			}
		}
	})
})
