// @vitest-environment jsdom
// Ways `persistedViews` could lose the views a person made. Each test says what must survive; one that fails is a real loss.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { persistedViews, type ViewStore } from './persisted-views.svelte'
import { makeView, type ViewConfig } from './core/view'
import type { Field } from './core/model'

const fields: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }]
const starters = () => [makeView(fields, { name: 'All' })]
const make = (store?: ViewStore) => persistedViews('t:views', () => fields, starters, { store, saveAfter: 500 })
const names = (v: { all: ViewConfig[] }) => v.all.map((x) => x.name)
const named = (name: string) => ({ ...makeView(fields, { name }) })
const change = async (fn: () => void, ms = 0) => {
	fn()
	flushSync()
	await vi.advanceTimersByTimeAsync(ms)
	flushSync()
}

beforeEach(() => (localStorage.clear(), vi.useFakeTimers()))
afterEach(() => (vi.restoreAllMocks(), vi.useRealTimers()))

describe('persistedViews in this browser', () => {
	it('two tabs: a view made in one survives a change in the other', async () => {
		const a = make()
		await change(() => (a.view.name = 'Everything'))
		const b = make()
		await change(() => a.add!('board'))
		await change(() => (b.view.name = 'All of it'))
		expect(names(make())).toContain('Board')
	})
	it('one view that can’t be read doesn’t take the others with it', async () => {
		const a = make()
		await change(() => (a.add!('board'), a.add!('table')))
		const kept = JSON.parse(localStorage.getItem('t:views')!)
		delete kept.all[1].kind
		localStorage.setItem('t:views', JSON.stringify(kept))
		expect(names(make())).toContain(kept.all[2].name)
	})
	it('storage that’s full doesn’t throw into the app, and the views last the visit', async () => {
		const a = make()
		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('full', 'QuotaExceededError')
		})
		await change(() => a.add!('board'))
		expect(names(a)).toContain('Board')
	})
})

describe('persistedViews with a store', () => {
	const server = (all: ViewConfig[] | null = null) => {
		const s = { all: all && structuredClone(all), failing: false, delays: [] as number[], saves: 0 }
		const store: ViewStore = {
			load: async () => {
				if (s.failing) throw new Error('offline')
				return structuredClone(s.all)
			},
			save: async (v) => {
				s.saves++
				const got = structuredClone(v)
				const ms = s.delays.shift()
				if (ms) await new Promise((r) => setTimeout(r, ms))
				if (s.failing) throw new Error('offline')
				s.all = got
			},
		}
		return { s, store }
	}
	it('a view made on another device while this one had an unsent change survives', async () => {
		const { s, store } = server([named('All')])
		const a = make(store)
		await change(() => {}, 1000)
		s.failing = true
		await change(() => (a.view.name = 'Renamed here'), 600)
		// Another device adds a view while this browser is closed.
		s.failing = false
		s.all = [...s.all!, named('Made on the phone')]
		vi.clearAllTimers()
		make(store)
		await change(() => {}, 5000)
		expect(s.all!.map((v) => v.name)).toContain('Made on the phone')
	})
	it('a view made on another device while this tab was open survives a change here', async () => {
		const { s, store } = server([named('All')])
		const a = make(store)
		await change(() => {}, 1000)
		s.all = [...s.all!, named('Made on the phone')]
		await change(() => (a.view.name = 'Renamed here'), 1000)
		expect(s.all!.map((v) => v.name)).toContain('Made on the phone')
	})
	it('an older save never lands after a newer one', async () => {
		const { s, store } = server([named('All')])
		const a = make(store)
		await change(() => {}, 1000)
		s.delays = [3000, 10]
		await change(() => (a.view.name = 'one'), 600)
		await change(() => (a.view.name = 'two'), 10_000)
		expect(s.all![0].name).toBe('two')
	})
	it('a save that failed goes again, and a reload before it does keeps the change', async () => {
		const { s, store } = server([named('All')])
		const a = make(store)
		await change(() => {}, 1000)
		s.failing = true
		await change(() => (a.view.name = 'mine'), 600)
		s.failing = false
		await change(() => {}, 5000)
		expect(s.all![0].name).toBe('mine')
	})
	it('views that couldn’t be read are never replaced by the starters', async () => {
		const { s, store } = server([named('Kept')])
		s.failing = true
		const a = make(store)
		await change(() => {}, 1000)
		s.failing = false
		await change(() => (a.view.name = 'x'), 5000)
		expect(s.all!.map((v) => v.name)).toEqual(['Kept'])
	})
	it('a change made before the store answered isn’t dropped', async () => {
		const { s, store } = server([named('Kept')])
		const slow: ViewStore = { ...store, load: () => new Promise((r) => setTimeout(() => r(structuredClone(s.all)), 1000)) }
		const a = make(slow)
		await change(() => {}, 10)
		await change(() => a.add!('board'), 5000)
		expect(names(a)).toEqual(expect.arrayContaining(['Kept', 'Board']))
	})
})
