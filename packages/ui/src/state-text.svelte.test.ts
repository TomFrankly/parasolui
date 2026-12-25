/** The text `persisted` saves: always `JSON.stringify`'s, made by reading only what's around a change. */
import { describe, expect, it } from 'vitest'
import { flushSync, untrack } from 'svelte'
import { StateText } from './state-text.svelte'

/** An effect that keeps the text of `holder.v`, and how often it ran. */
function follow(holder: { v: unknown; beat: number }) {
	const seen = { text: undefined as string | undefined, runs: 0 }
	const stop = $effect.root(() => {
		const text = new StateText()
		$effect(() => {
			void holder.beat
			seen.runs++
			seen.text = text.read(holder.v)
		})
	})
	flushSync()
	return { seen, stop }
}

it('hears a value change where Svelte tells of none read through a property’s descriptor, as before 5.57.1', () => {
	// (Over an object of its own: a proxy's descriptors are checked against its target's, which would be a read of the state.)
	const old = <T extends object>(state: T): T =>
		new Proxy({} as T, {
			get: (_, k) => {
				const v = Reflect.get(state, k)
				return typeof v === 'object' && v !== null ? old(v) : v
			},
			ownKeys: () => Reflect.ownKeys(state),
			getOwnPropertyDescriptor: (_, k) => untrack(() => Reflect.getOwnPropertyDescriptor(state, k)),
		})
	const long = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`k${i}`, 'w'.repeat(100)]))
	for (const more of [{}, long]) {
		const value = $state<Record<string, unknown>>({ theme: 'dark', deep: { n: 1 }, ...more })
		const { seen, stop } = follow({ v: old(value), beat: 0 })
		for (const change of [() => (value.theme = 'light'), () => ((value.deep as { n: number }).n = 2), () => (value.theme = 'paper')]) {
			change()
			flushSync()
			expect(seen.text).toBe(JSON.stringify(value))
		}
		stop()
	}
})

const random = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647
class Told {
	n = 1
	toJSON(key: string) {
		return `${key}:${this.n}`
	}
}
const KEYS = ['a', 'title', '7', '12', '-1', 'x"y', 'é', '', '__proto__x', 'length']
const VALUES = [0, -0, NaN, Infinity, 1e21, true, null, undefined, '', 'é', '👩‍👩‍👧', '\ud800', '"7":', 'שלום', '\u2028\n"', 'x'.repeat(90)]

function made(r: () => number, deep = 0): unknown {
	const k = r()
	const of = <T,>(list: T[]) => list[Math.floor(r() * list.length)]!
	if (deep > 3 || k < 0.4) return of(VALUES)
	if (k < 0.43) return of([() => new Date(1e12), () => new Told(), () => new Map([[1, 2]]), () => () => 1, () => Symbol('s'), () => Object.freeze({ a: { b: 1 } })])()
	if (k < 0.7) return Array.from({ length: Math.floor(r() * 5) }, () => made(r, deep + 1))
	return Object.fromEntries(Array.from({ length: Math.floor(r() * 5) }, () => [of(KEYS), made(r, deep + 1)]))
}
const item = (r: () => number, i: number) => ({ id: `i${i}`, name: 'w'.repeat(r() * 200), more: made(r, 2) })

/** One change somewhere in `at`. */
function change(r: () => number, at: any): void {
	for (let i = 0; i < 5 && r() < 0.8; i++) {
		const inner = Object.keys(at).filter((k) => at[k] && typeof at[k] === 'object' && !Object.isFrozen(at[k]) && !(at[k] instanceof Date))
		if (!inner.length) break
		at = at[inner[Math.floor(r() * inner.length)]!]
	}
	const what = r()
	if (at instanceof Map) return void at.set(1, r())
	if (at instanceof Told) return void (at.n = r())
	const keys = Object.keys(at)
	const key = keys.length && r() < 0.7 ? keys[Math.floor(r() * keys.length)]! : KEYS[Math.floor(r() * (KEYS.length - 1))]!
	if (Array.isArray(at)) {
		if (what < 0.3) at.push(made(r))
		else if (what < 0.5) at.splice(Math.floor(r() * at.length), 1)
		else if (what < 0.6) at.reverse()
		else if (what < 0.7) at.unshift(item(r, 900))
		else if (at.length) at[Math.floor(r() * at.length)] = made(r)
	} else if (what < 0.6) at[key] = made(r)
	else if (what < 0.75) delete at[key]
	else at[key] = item(r, 901)
}

describe('StateText', () => {
	it('is JSON.stringify after any change, long value or short', () => {
		for (let seed = 1; seed <= 16; seed++) {
			const r = random(seed * 7919)
			const list = Array.from({ length: [0, 4, 30, 60][seed % 4]! }, (_, i) => item(r, i))
			const holder = $state({ v: (seed % 3 ? { all: list, current: 'i1' } : Object.fromEntries(list.map((x) => [x.id, x]))) as any, beat: 0 })
			const { seen, stop } = follow(holder)
			for (let step = 0; step < 25; step++) {
				change(r, holder.v)
				flushSync()
				// What isn't state changes with nothing said: the next change of anything has to bring it.
				if (seen.text !== JSON.stringify(holder.v)) holder.beat++
				flushSync()
				if (seen.text !== JSON.stringify(holder.v)) expect(seen.text, `seed ${seed}, step ${step}`).toBe(JSON.stringify(holder.v))
			}
			stop()
		}
	})

	/** How many of the items one change has read again. */
	function readFor(n: number, act: (list: { id: string; name: string }[]) => void) {
		let reads = 0
		const list = Array.from({ length: n }, (_, i) => ({ id: `i${i}`, name: 'A name of some length', at: new Array(20).fill(i) }))
		const holder = $state({ v: { all: list, current: 'i1' } as any, beat: 0 })
		const { seen, stop } = follow(holder)
		act(holder.v.all)
		flushSync()
		const stringify = JSON.stringify
		JSON.stringify = ((v: unknown, ...rest: []) => (reads++, stringify(v, ...rest))) as typeof JSON.stringify
		try {
			act(holder.v.all)
			flushSync()
		} finally {
			JSON.stringify = stringify
		}
		expect(seen.text).toBe(JSON.stringify(holder.v))
		stop()
		return reads
	}

	it('reads what is around a change, however long the rest is', () => {
		const rename = (list: { name: string }[]) => (list[3]!.name += '!')
		expect(readFor(2000, rename)).toBe(readFor(200, rename))
		const add = (list: { id: string; name: string }[]) => list.push({ id: 'new', name: 'New' })
		expect(readFor(2000, add)).toBe(readFor(200, add))
	})

	it('says so when the value can’t be JSON', () => {
		const text = new StateText()
		expect(() => text.read({ a: { b: 1n } })).toThrow(TypeError)
		const loop: Record<string, unknown> = {}
		loop.self = loop
		expect(() => text.read(loop)).toThrow(/circular/i)
		expect(text.read({ a: 1 })).toBe('{"a":1}')
	})
})
