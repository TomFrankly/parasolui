import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { persistedMap } from './persisted.svelte'

const full = new DOMException('The quota has been exceeded.', 'QuotaExceededError')
/** The storage takes nothing while `is`. */
const refuses = { is: false }
let now = 1000
beforeEach(() => {
	refuses.is = false
	vi.spyOn(Date, 'now').mockImplementation(() => ++now)
	const setItem = Storage.prototype.setItem
	vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
		if (refuses.is) throw full
		setItem.call(this, key, value)
	})
})
afterEach(() => {
	vi.restoreAllMocks()
	localStorage.clear()
})
const jsonIn = (key: string) => JSON.parse(localStorage.getItem(key)!).value
/** Runs `read` in an effect, counting. */
function follow<T>(read: () => T) {
	const seen = { runs: 0, value: undefined as T | undefined }
	const stop = $effect.root(() => {
		$effect(() => {
			seen.value = read()
			seen.runs++
		})
	})
	flushSync()
	return { seen, stop }
}

describe('persistedMap', () => {
	it('does what a plain list of the last ones set does, over visits, with storage that comes and goes', () => {
		let seed = 11
		const r = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32
		const IDS = ['a', 'b', '', '1', '__proto__', 'constructor', 'é', '👩‍💻', 'a:b', 'long '.repeat(40), 'x', 'y', 'z']
		const VALUES = [0, -0, NaN, 1.5, '', 'text', '"},"value":3}', null, true, [], [1, undefined], { at: 1, value: 2 }, { a: 'ü' }, undefined]
		for (let round = 0; round < 40; round++) {
			refuses.is = false
			localStorage.clear()
			localStorage.setItem('t:other', '{"theme":"dark"}')
			localStorage.setItem('tt:a', '5')
			const limit = [1, 3, 8, 1000][round % 4]!
			// What's stored, the one set last at the end, and what this visit couldn't store.
			let kept: [string, string][] = []
			let unsaved: [string, string][] = []
			const without = (list: [string, string][], id: string) => list.filter(([k]) => k !== id)
			let map = persistedMap<unknown>('t', { limit })
			for (let step = 0; step < 60; step++) {
				const id = IDS[Math.floor(r() * IDS.length)]!
				const what = r()
				if (what < 0.05) {
					map = persistedMap<unknown>('t', { limit })
					unsaved = []
				} else if (what < 0.1) refuses.is = !refuses.is
				else if (what < 0.2) {
					map.delete(id)
					kept = without(kept, id)
					unsaved = without(unsaved, id)
				} else {
					const value = VALUES[Math.floor(r() * VALUES.length)]
					const json = JSON.stringify(value) as string | undefined
					map.set(id, value)
					if (json === undefined) {
						kept = without(kept, id)
						unsaved = without(unsaved, id)
					} else if (refuses.is) {
						// The same as what's stored already, set last: nothing to save.
						if (kept.at(-1)?.[0] !== id || kept.at(-1)?.[1] !== json || unsaved.some(([k]) => k === id)) unsaved = [...without(unsaved, id), [id, json] as [string, string]].slice(-limit)
					} else {
						for (const [k, j] of [...without(unsaved, id), [id, json] as [string, string]]) kept = [...without(kept, k), [k, j] as [string, string]]
						kept = kept.slice(-limit)
						unsaved = []
					}
				}
				for (const k of IDS) {
					const json = new Map([...kept, ...unsaved]).get(k)
					expect(map.get(k), `round ${round}, step ${step}, ${k}`).toEqual(json === undefined ? undefined : JSON.parse(json))
				}
				expect(Object.keys(localStorage).filter((k) => k.startsWith('t:') && k !== 't:other')).toHaveLength(kept.length)
			}
			expect([localStorage.getItem('t:other'), localStorage.getItem('tt:a')]).toEqual(['{"theme":"dark"}', '5'])
		}
	})

	it('shares no entry with a map whose name starts with its own', () => {
		const notes = persistedMap<number>('app:notes', { limit: 2 })
		const folds = persistedMap<number>('app:notes:folds', { limit: 2 })
		folds.set('one', 1)
		folds.set('two', 2)
		for (let i = 0; i < 5; i++) notes.set(`n${i}`, i)
		expect([folds.get('one'), folds.get('two'), notes.get('n3'), notes.get('n4'), notes.get('n2')]).toEqual([1, 2, 3, 4, undefined])
		notes.set('folds:one', 9)
		notes.set('100%3A', 8)
		expect([folds.get('one'), notes.get('folds:one'), notes.get('100%3A'), notes.get('100:')]).toEqual([1, 9, 8, undefined])
		// Listed again by the next visit, where the other's entries are newer.
		folds.set('two', 3)
		const next = persistedMap<number>('app:notes', { limit: 2 })
		next.set('n9', 9)
		expect([folds.get('one'), folds.get('two'), next.get('folds:one'), next.get('100%3A'), next.get('n9')]).toEqual([1, 3, undefined, 8, 9])
	})

	it('what storage refused gives way to what was set since, here or in another tab', () => {
		const map = persistedMap<string>('t', { limit: 2 })
		refuses.is = true
		map.set('a', 'mine')
		map.set('b', 'mine')
		refuses.is = false
		const { seen, stop } = follow(() => map.get('a'))
		localStorage.setItem('t:a', `{"at":${Date.now()},"value":"theirs"}`)
		map.set('c', 'mine')
		flushSync()
		expect([map.get('a'), map.get('b'), map.get('c'), seen.value]).toEqual(['theirs', undefined, 'mine', 'theirs'])
		stop()
	})

	it('tries what storage refused once more as the page closes', () => {
		const map = persistedMap<string>('t')
		refuses.is = true
		map.set('a', 'mine')
		dispatchEvent(new Event('pagehide'))
		expect(localStorage.length).toBe(0)
		refuses.is = false
		dispatchEvent(new Event('pagehide'))
		expect(jsonIn('t:a')).toBe('mine')
		// Nothing left to save: a page that comes back and closes again writes nothing.
		localStorage.clear()
		dispatchEvent(new Event('pagehide'))
		expect(localStorage.length).toBe(0)
	})

	it('writes one entry a set and reads no other, however many there are', () => {
		for (let i = 0; i < 2000; i++) localStorage.setItem(`t:n${i}`, `{"at":${i},"value":${i}}`)
		const map = persistedMap<number>('t', { limit: 5000 })
		const read = vi.spyOn(Storage.prototype, 'getItem')
		const written = vi.mocked(Storage.prototype.setItem)
		written.mockClear()
		map.set('n5', 1)
		map.set('n5', 2)
		map.set('n9', 3)
		expect(written).toHaveBeenCalledTimes(3)
		expect(read.mock.calls.every(([key]) => key === 't:n5' || key === 't:n9')).toBe(true)
		// The same again: nothing to do.
		map.set('n9', 3)
		expect(written).toHaveBeenCalledTimes(3)
		// A new one: the ids are listed once, to know which to let go of.
		map.set('new 1', 1)
		read.mockClear()
		map.set('new 2', 1)
		expect(read.mock.calls.length).toBeLessThan(5)
	})

	it('runs only the readers of the entry that changed', () => {
		const map = persistedMap<number>('t', { limit: 2 })
		const [a, b] = [follow(() => map.get('a')), follow(() => map.get('b'))]
		map.set('a', 1)
		flushSync()
		expect([a.seen, b.seen]).toEqual([
			{ runs: 2, value: 1 },
			{ runs: 1, value: undefined },
		])
		map.set('b', 7)
		map.set('a', 1)
		flushSync()
		expect([a.seen.runs, b.seen.value]).toEqual([2, 7])
		// Past the limit, the one set longest ago is gone for its reader too.
		map.set('c', 3)
		flushSync()
		expect(b.seen.value).toBeUndefined()
		map.delete('a')
		flushSync()
		expect(a.seen).toEqual({ runs: 3, value: undefined })
		a.stop()
		b.stop()
	})

	it('with sync, hears another tab for as long as something reads', async () => {
		const add = vi.spyOn(window, 'addEventListener')
		const remove = vi.spyOn(window, 'removeEventListener')
		const map = persistedMap<number>('t', { sync: true })
		expect(add).not.toHaveBeenCalled()
		const a = follow(() => map.get('a'))
		const other = (value: number) => {
			const [oldValue, newValue] = [localStorage.getItem('t:a'), `{"at":${Date.now()},"value":${value}}`]
			localStorage.setItem('t:a', newValue)
			window.dispatchEvent(new StorageEvent('storage', { key: 't:a', oldValue, newValue }))
			flushSync()
		}
		other(4)
		expect(a.seen).toEqual({ runs: 2, value: 4 })
		other(4)
		expect(a.seen.runs).toBe(2)
		localStorage.clear()
		window.dispatchEvent(new StorageEvent('storage', { key: null }))
		flushSync()
		expect(a.seen.value).toBeUndefined()
		a.stop()
		await new Promise((r) => setTimeout(r))
		expect(remove).toHaveBeenCalledTimes(1)
	})

	it('doesn’t let go of an entry another tab has set since', () => {
		const [here, there] = [persistedMap<number>('t', { limit: 2 }), persistedMap<number>('t', { limit: 2 })]
		here.set('a', 1)
		here.set('b', 1)
		there.set('a', 2)
		here.set('c', 1)
		expect([here.get('a'), here.get('b'), here.get('c')]).toEqual([2, undefined, 1])
	})

	it('tells of a save that failed once each, and leaves out what `valid` turns away', () => {
		const onerror = vi.fn()
		const map = persistedMap<number>('t', { onerror, valid: (v) => typeof v === 'number' })
		refuses.is = true
		map.set('a', 1)
		expect(onerror.mock.calls).toEqual([[full]])
		expect(map.get('a')).toBe(1)
		refuses.is = false
		map.set('b', 2)
		expect(persistedMap('t').get('a')).toBe(1)
		expect(onerror).toHaveBeenCalledTimes(1)
		localStorage.setItem('t:a', '{"at":5,"value":"one"}')
		localStorage.setItem('t:b', 'not an entry')
		expect([map.get('a'), map.get('b')]).toEqual([undefined, undefined])
	})
})
