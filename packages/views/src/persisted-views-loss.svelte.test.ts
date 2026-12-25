// @vitest-environment jsdom
// Ways `persistedViews` could lose the views a person made. Each test says what must survive; one that fails is a real loss.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { persistedViews, type ViewChange, type ViewStore } from './persisted-views.svelte'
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
	it('a search typed after a change doesn’t put its save off', async () => {
		const { s, store } = server([named('All')])
		const a = make(store)
		await change(() => {}, 1000)
		await change(() => (a.view.name = 'Mine'), 100)
		for (let i = 1; i < 5; i++) await change(() => (a.view.search = 'x'.repeat(i)), 100)
		await change(() => {}, 5)
		expect(s.all![0].name).toBe('Mine')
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
		// What a view does by itself as its source's properties arrive isn't a change of anyone's.
		await change(() => a.view.fields.push({ id: 'new' }), 5000)
		expect(s.all!.map((v) => v.name)).toEqual(['Kept'])
	})
	it('and a view made while they couldn’t be read joins them once they can', async () => {
		const { s, store } = server([named('Kept')])
		s.failing = true
		const a = make(store)
		await change(() => a.add!('board'), 1000)
		expect(a.error).toBe('offline')
		s.failing = false
		await change(() => {}, 5000)
		expect(s.all!.map((v) => v.name)).toEqual(['Kept', 'Board'])
		expect([names(a), a.error]).toEqual([['Kept', 'Board'], null])
	})
	describe('refresh()', () => {
		it('shows what another device changed, and keeps and sends what isn’t saved here', async () => {
			const { s, store } = server([named('All'), named('B')])
			const a = make(store)
			await change(() => {}, 1000)
			const kept = a.all[1]
			s.all = [{ ...s.all![0], density: 'roomy' }, s.all![1], named('Made on the phone')]
			await change(() => (a.view.name = 'Renamed here'))
			let done = false
			await change(() => void a.refresh().then(() => (done = true)))
			expect(done).toBe(true)
			expect(names(a)).toEqual(['Renamed here', 'B', 'Made on the phone'])
			expect([a.view.density, a.all[1] === kept]).toEqual(['roomy', true])
			expect(s.all!.map((v) => v.name)).toEqual(names(a))
		})
		it('takes away a view another device made and deleted again', async () => {
			const { s, store } = server([named('All')])
			const before = s.all!
			const a = make(store)
			await change(() => {}, 1000)
			s.all = [...before, named('Made on the phone')]
			await change(() => void a.refresh())
			expect(names(a)).toEqual(['All', 'Made on the phone'])
			s.all = before
			await change(() => void a.refresh())
			expect(names(a)).toEqual(['All'])
			expect(s.saves).toBe(0)
		})
		it('waits for a save under way, so an older answer takes nothing back', async () => {
			const { s, store } = server([named('All')])
			const a = make(store)
			await change(() => {}, 1000)
			s.delays = [3000]
			await change(() => a.add!('board'), 600)
			await change(() => void a.refresh(), 100)
			await change(() => {}, 5000)
			expect(names(a)).toEqual(['All', 'Board'])
			expect(s.all!.map((v) => v.name)).toEqual(['All', 'Board'])
		})
		it('says when the store can’t be read; with nothing unsaved that’s no error of saving', async () => {
			const { s, store } = server([named('All')])
			const a = make(store)
			await change(() => {}, 1000)
			s.failing = true
			const said = vi.fn()
			await change(() => void a.refresh().catch((e: Error) => said(e.message)))
			expect([said.mock.calls, a.error]).toEqual([[['offline']], null])
			expect(names(a)).toEqual(['All'])
			await change(() => (a.view.name = 'Renamed here'))
			await change(() => void a.refresh().catch((e: Error) => said(e.message)))
			expect([said.mock.calls.length, a.error]).toEqual([2, 'offline'])
			s.failing = false
			await change(() => {}, 5000)
			expect([s.all![0].name, a.error]).toEqual(['Renamed here', null])
		})
		it('called before the store’s first answer, it comes after it', async () => {
			const { s, store } = server([named('Kept')])
			const a = make(store)
			await change(() => void a.refresh(), 10)
			expect([names(a), a.ready, s.saves]).toEqual([['Kept'], true, 0])
		})
		it('without a store does nothing', async () => {
			const a = make()
			await a.refresh()
			expect(names(a)).toEqual(['All'])
		})
	})
	it('two devices change different things about one view: both stay', async () => {
		const { s, store } = server([named('All')])
		const a = make(store)
		await change(() => {}, 1000)
		s.all![0].fields[0].width = 300
		s.all![0].density = 'roomy'
		await change(() => (a.view.name = 'Renamed here'), 1000)
		expect(s.all).toMatchObject([{ name: 'Renamed here', density: 'roomy', fields: [{ id: 'name', width: 300 }] }])
		expect(a.view.density).toBe('roomy')
	})
	it('a view deleted here stays deleted, and one changed elsewhere meanwhile comes back', async () => {
		const { s, store } = server([named('All'), named('B'), named('C')])
		const a = make(store)
		await change(() => {}, 1000)
		s.all![2].name = 'C, from the phone'
		await change(() => (a.remove!(a.all[2]), a.remove!(a.all[1])), 1000)
		expect(s.all!.map((v) => v.name)).toEqual(['All', 'C, from the phone'])
	})
	it('a `load` that always gives what it first gave takes nothing back', async () => {
		const { s, store } = server([named('All')])
		const first = structuredClone(s.all)
		const a = make({ ...store, load: async () => structuredClone(first) })
		await change(() => {}, 1000)
		await change(() => (a.view.name = 'one'), 1000)
		await change(() => a.add!('board'), 1000)
		await change(() => (a.view.name = 'two'), 1000)
		expect(s.all!.map((v) => v.name)).toEqual(['one', 'two'])
		expect(names(a)).toEqual(['one', 'two'])
	})
	it('views made here before the app had a store join the store’s; the first visit’s own don’t', async () => {
		const before = make()
		await change(() => before.add!('board'))
		const { s, store } = server([named('Kept')])
		make(store)
		await change(() => {}, 1000)
		expect(s.all!.map((v) => v.name)).toEqual(['Kept', 'Board'])
	})
	it('changes an earlier version of the kit had not sent go in, and take nothing out', async () => {
		const [all, mine] = [named('All'), named('Made here')]
		localStorage.setItem('t:views', JSON.stringify({ all: [{ ...all, name: 'Renamed here' }, mine], current: all.id, unsent: true, shared: true }))
		const { s, store } = server([all, named('Made on the phone')])
		make(store)
		await change(() => {}, 1000)
		expect(s.all!.map((v) => v.name).sort()).toEqual(['Made here', 'Made on the phone', 'Renamed here'])
		expect(JSON.parse(localStorage.getItem('t:views')!)).not.toHaveProperty('unsent')
	})
	it('asks before closing only when neither the store nor this browser took a change', async () => {
		const asks = () => {
			const e = new Event('beforeunload', { cancelable: true })
			window.dispatchEvent(e)
			return e.defaultPrevented
		}
		const { s, store } = server([named('All')])
		const a = make(store)
		await change(() => {}, 1000)
		s.failing = true
		await change(() => (a.view.name = 'x'), 1000)
		expect([a.error, asks()]).toEqual(['offline', false])
		const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('full', 'QuotaExceededError')
		})
		await change(() => (a.view.name = 'xy'), 1000)
		expect(asks()).toBe(true)
		full.mockRestore()
		s.failing = false
		await change(() => {}, 20_000)
		expect([a.error, asks(), s.all![0].name]).toEqual([null, false, 'xy'])
	})
	it('two devices, at random: no view either made is lost', async () => {
		for (let seed = 1; seed <= Number(process.env.RUNS ?? 60); seed++) {
			localStorage.clear()
			let n = seed
			const random = () => ((n = (n * 16807) % 2147483647), n / 2147483647)
			const { s, store } = server([named('All')])
			const keys = ['one', 'two']
			const open = (key: string) => persistedViews(key, () => fields, starters, { store, saveAfter: 100 })
			const tabs = keys.map(open)
			await change(() => {}, 200)
			const made: string[] = []
			for (let i = 0; i < 12; i++) {
				const at = random() < 0.5 ? 0 : 1
				const roll = random()
				if (roll < 0.4) {
					const name = `v${made.length}`
					await change(() => (tabs[at].add!('list'), (tabs[at].view.name = name)), random() * 200)
					made.push(name)
				} else if (roll < 0.6) s.failing = !s.failing
				else if (roll < 0.75) {
					vi.clearAllTimers()
					tabs[at] = open(keys[at])
					await change(() => {}, 1)
				} else await change(() => {}, random() * 1000)
			}
			s.failing = false
			// Both come back one after the other, so neither's save lands on the other's.
			vi.clearAllTimers()
			for (const key of keys) (open(key), await change(() => {}, 5000))
			expect(s.all!.map((v) => v.name), `seed ${seed}`).toEqual(expect.arrayContaining(made))
		}
	}, 60_000)
	/** What `saveChanges` says to do, done to a list. */
	const put = (list: ViewConfig[], changes: ViewChange[]) => {
		const out = [...list]
		for (const c of changes) {
			if ('view' in c) {
				const at = out.findIndex((v) => v?.id === c.view.id)
				out.splice(at < 0 ? out.length : at, at < 0 ? 0 : 1, c.view)
			} else if ('remove' in c) out.splice(0, out.length, ...out.filter((v) => v?.id !== c.remove))
			else {
				const at = (v: ViewConfig) => (c.order.includes(v?.id) ? c.order.indexOf(v.id) : Infinity)
				out.sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)))
			}
		}
		return out
	}
	/** A store told only what changed. */
	const told = (all: ViewConfig[] | null) => {
		const { s, store } = server(all)
		const changes: ViewChange[][] = []
		store.saveChanges = async (c) => {
			changes.push(structuredClone(c))
			if (s.failing) throw new Error('offline')
			s.all = put(s.all ?? [], structuredClone(c))
		}
		return { s, store, changes }
	}
	describe('and `saveChanges`', () => {
		const views = (n: number) => Array.from({ length: n }, (_, i) => ({ ...named(`v${i}`), id: `v${i}` }))
		it('is told the one view that changed, one deleted, and an order only when a view moved', async () => {
			const { s, store, changes } = told(views(30))
			const a = make(store)
			await change(() => {}, 1000)
			await change(() => (a.all[3].name = 'Mine'), 600)
			await change(() => a.remove!(a.all[5]), 600)
			await change(() => a.add!('board'), 600)
			await change(() => a.duplicateAs!(a.all[0], 'list'), 600)
			const added = s.all![s.all!.length - 1].id
			expect(changes.map((c) => c.map((x) => ('view' in x ? x.view.name : 'remove' in x ? x.remove : x.order.length)))).toEqual([['Mine'], ['v5'], ['Board'], [a.all[1].name, 31]])
			expect([s.saves, added, s.all!.map((v) => v.id)]).toEqual([0, a.all[30].id, a.all.map((v) => v.id)])
		})
		it('two devices that change different views in the same moment both keep theirs', async () => {
			const { s, store } = told(views(3))
			const slow: ViewStore = { ...store, saveChanges: async (c) => (await new Promise((r) => setTimeout(r, 50)), store.saveChanges!(c)) }
			const [a, b] = ['one', 'two'].map((key) => persistedViews(key, () => fields, starters, { store: slow, saveAfter: 100 }))
			await change(() => {}, 1000)
			await change(() => ((a.all[0].name = 'A’s'), (b.all[1].name = 'B’s'), b.add!('board')), 1000)
			expect(s.all!.map((v) => v.name)).toEqual(['A’s', 'B’s', 'v2', 'Board'])
		})
		it('gives an empty store, or one emptied since, every view', async () => {
			const { s, store } = told(null)
			const a = make(store)
			await change(() => {}, 1000)
			expect(s.all).toHaveLength(1)
			await change(() => a.add!('board'), 1000)
			s.all = []
			await change(() => (a.all[0].name = 'Mine'), 1000)
			expect([s.saves, s.all!.map((v) => v.name)]).toEqual([2, ['Mine', 'Board']])
		})
		it('a `load` that always gives its first answer loses nothing', async () => {
			const { s, store } = told(views(2))
			const first = structuredClone(s.all)
			const a = make({ ...store, load: async () => structuredClone(first) })
			await change(() => {}, 1000)
			await change(() => (a.all[0].name = 'Mine'), 1000)
			await change(() => a.add!('board'), 1000)
			await change(() => a.remove!(a.all[2]), 1000)
			expect(s.all!.map((v) => v.name)).toEqual(['Mine', 'v1'])
		})
		it('another device that went back to an earlier list is put right, as by a store that takes them all', async () => {
			for (const { s, store } of [server(views(3)), told(views(3))]) {
				localStorage.clear()
				const [a, first] = [make(store), structuredClone(s.all)]
				await change(() => {}, 1000)
				await change(() => ((a.all[0].name = 'Mine'), a.remove!(a.all[1])), 1000)
				s.all = structuredClone(first)
				await change(() => (a.all[1].name = 'Mine too'), 1000)
				expect(s.all!.map((v) => v.name)).toEqual(['Mine', 'Mine too'])
			}
		})
		it('a view the store was never sent again, deleted here, stays deleted when another device saves', async () => {
			// (`makeView` leaves a property's `hidden` undefined, which a store of the app's own may keep.)
			const { s, store } = told(views(3))
			const a = make(store)
			await change(() => {}, 1000)
			await change(() => (a.all[0].name = 'Mine'), 1000)
			s.all![1].name = 'Theirs'
			await change(() => a.remove!(a.all[2]), 1000)
			expect([names(a), s.all!.map((v) => v.name)]).toEqual([['Mine', 'Theirs'], ['Mine', 'Theirs']])
		})
		it('leaves what can’t be read as it is, and sends all where such a thing has no id and isn’t there', async () => {
			const odd = [null, { from: 'later' }, { id: 'x', layout: 9 }] as unknown as ViewConfig[]
			const { s, store, changes } = told([odd[0], ...views(2), odd[1], odd[2]])
			const a = make(store)
			await change(() => {}, 1000)
			await change(() => (a.all[0].name = 'Mine'), 1000)
			expect([changes.length, s.saves, s.all]).toEqual([1, 0, [odd[0], { ...a.saved[0] }, { ...a.saved[1] }, odd[1], odd[2]]])
			s.failing = true
			await change(() => (a.all[0].name = 'Later'), 600)
			vi.clearAllTimers()
			// Another device's list hasn't them; the change not sent yet still goes with them.
			s.all = views(2)
			s.failing = false
			make(store)
			await change(() => {}, 5000)
			expect([s.all!.length, s.all![1].name, s.saves]).toEqual([5, 'Later', 1])
		})
		it('at random, leaves in the store what one that takes every view has', async () => {
			for (let seed = 1; seed <= Number(process.env.RUNS ?? 40); seed++) {
				const start: ViewConfig[] = JSON.parse(JSON.stringify(views(3)))
				const worlds = [server(start), told(start)]
				const kept: string[] = []
				for (const { s, store } of worlds) {
					localStorage.clear()
					let n = seed
					const random = () => ((n = (n * 16807) % 2147483647), n / 2147483647)
					const open = (key: string) => persistedViews(key, () => fields, starters, { store, saveAfter: 100, drafts: seed % 2 === 0 })
					const tabs = ['one', 'two'].map(open)
					await change(() => {}, 200)
					let log = ''
					for (let i = 0; i < 25; i++) {
						const at = random() < 0.5 ? 0 : 1
						const [t, roll] = [tabs[at], random()]
						const v = t.all[Math.floor(random() * t.all.length)]
						await change(() => {
							if (roll < 0.2) (t.add!('list'), (t.view.name = `n${i}`))
							else if (roll < 0.4) v.name = `n${i}`
							else if (roll < 0.55) t.remove!(v)
							else if (roll < 0.65) t.duplicateAs!(v, 'board')
							else if (roll < 0.75) t.all.unshift(t.all.pop()!)
							else if (roll < 0.8) (t.save?.(v), (v.search = 'typed'))
							else if (roll < 0.85) (vi.clearAllTimers(), (tabs[at] = open(['one', 'two'][at])))
							else if (roll < 0.9) s.failing = !s.failing
						}, random() < 0.5 ? 2000 : 40)
						log += `${at} ${roll.toFixed(2)} ${s.all!.map((x) => x.name)} | ${tabs.map((x) => x.all.map((y) => y.name))}\n`
					}
					s.failing = false
					await change(() => {}, 70_000)
					kept.push(`${log}${s.all!.map((x) => x.name)}`)
				}
				expect(kept[1], `seed ${seed}`).toBe(kept[0])
			}
		}, 60_000)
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
