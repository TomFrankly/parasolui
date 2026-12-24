// persistSource saves only what changed since the last save: the text it keeps is the one a save of everything would give,
// whatever changed in between, and the work doesn't grow with the rows that didn't change.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Field, Value } from '../core/model'
import { MemorySource, type MemoryRow } from './memory.svelte'
import { persistSource, type PersistOptions, type SavedChange, type SourceStore } from './persist.svelte'
import { changesOf, withChanges, type SavedSource, type Stored } from './saved-source'
import { changedInPlace, movesOf, readAgain, textOf } from './saved-parts'

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
	{ id: 'fav', name: 'Favorite', type: 'checkbox' },
]
const page = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const random = (seed: number) => () => {
	seed = (seed + 0x6d2b79f5) | 0
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const RUNS = Number((globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env.RUNS ?? 15)
const open: { stop(): void }[] = []
const persist = (source: MemorySource, more: Partial<PersistOptions> = {}) => {
	const p = persistSource(source, { key: 'app', ...more })
	open.push(p)
	return p
}
const text = () => localStorage.getItem('app')!
const told = () => window.dispatchEvent(new StorageEvent('storage', { key: 'app' }))
/** Awkward ids and values: numbers as ids, names every object has, quotes, emoji, halves of them, and what JSON has no word for. */
const IDS = ['a', 'b', '10', '2', '__proto__', 'constructor', 'x "y"', 'é']
const JSON_VALUES: Value[] = ['', 'Ada', '😀 "x",{\n', 'שלום', '\ud800', 0, 1.5, true, null, ['a', 'b'], []]
const VALUES: Value[] = [...JSON_VALUES, -0, NaN, undefined as unknown as Value]
/** One step anyone or anything can take: a person, undo, the app from outside, or the lists set whole. */
function step(source: MemorySource, r: () => number, n: number, values = VALUES): string {
	const pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)]
	const ids = source.data.map((x) => x.id)
	const row = () => (r() < 0.9 && ids.length ? pick(ids) : pick(IDS))
	const acts: Record<string, () => unknown> = {
		write: () => source.write([{ row: row(), field: pick(['name', 'n', 'fav', 'more']), value: pick(values) }, ...(r() < 0.3 ? [{ row: row(), field: 'n', value: n }] : [])]),
		same: () => ids.length && source.write([{ row: ids[0], field: 'n', value: source.data[0].values.n ?? null }]),
		page: () => source.setBody(row(), r() < 0.2 ? null : page(`${pick(['é', '"', '😀'])}${n}`)),
		add: () => source.addRow(r() < 0.5 ? undefined : Math.floor(r() * (ids.length + 1))),
		remove: () => source.removeRows([row(), row()]),
		restore: () => source.restoreRows(source.trashed().slice(0, 1).map((t) => t.id)),
		purge: () => source.purgeRows(source.trashed().slice(0, 1).map((t) => t.id)),
		undo: () => source.undo(),
		redo: () => source.redo(),
		move: () => source.moveRows([row()], Math.floor(r() * (ids.length + 1))),
		reorder: () => source.reorder([...ids].reverse()),
		put: () => source.put([{ id: row(), values: { name: `put ${n}` } }, { id: `new ${n}`, values: { n } }]),
		drop: () => source.drop([row()]),
		load: () => source.load(source.data.map((x) => (r() < 0.2 ? { id: x.id, values: { ...x.values, n } } : x))),
		field: () => source.updateField('n', { name: `N${n}` }),
		addField: () => (r() < 0.3 ? source.addField('number') : source.fields.length > 3 && source.removeField(source.fields[3].id)),
		all: () => source.transact('Several', () => (source.write([{ row: row(), field: 'n', value: n }]), source.setBody(row(), page(`t${n}`)), source.removeRows([row()]), source.addRow(0))),
		data: () => {
			source.data = source.data.map((x) => (r() < 0.3 ? { id: x.id, values: { ...x.values, n: -n } } : x)).slice(r() < 0.3 ? 1 : 0)
			source.updateField('n', { name: `N${n}` })
		},
		// A row and its page put in from outside, with no event of their own.
		outside: () => {
			source.data = [...source.data, { id: `out ${n}`, values: { n } }]
			source.bodies[`out ${n}`] = page(`out ${n}`)
			source.updateField('n', { name: `N${n}` })
		},
		bodies: () => {
			source.bodies = { [row()]: page(`all ${n}`) }
			source.updateField('n', { name: `N${n}` })
		},
	}
	const act = pick([...Object.keys(acts), 'write', 'write', 'write', 'page', 'page'])
	acts[act]()
	return act
}
const rows = (n: number, more: Record<string, Value> = {}): MemoryRow[] => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}`, n: i, ...more } }))

beforeEach(() => {
	localStorage.clear()
	vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
	for (const p of open.splice(0)) p.stop()
	vi.restoreAllMocks()
	vi.useRealTimers()
	vi.unstubAllGlobals()
})

describe('a save of what changed', () => {
	/** What `JSON.stringify` gives for everything the source holds, with the time and tabs of the save that was made. */
	const whole = (source: MemorySource) => {
		const { at, by, seen } = JSON.parse(text()) as Stored
		const bodies: [string, unknown][] = Object.keys(source.bodies).map((id) => [id, source.bodies[id]])
		return JSON.stringify({ v: 1, rows: source.data, fields: source.fields, ...(bodies.length ? { bodies: Object.fromEntries(bodies) } : {}), ...(source.trash.length ? { trash: source.trash } : {}), shipped: FIELDS.map((f) => f.id), at, by, seen })
	}
	it('leaves in localStorage the very text a save of everything would', () => {
		for (let seed = 1; seed <= 60; seed++) {
			localStorage.clear()
			const r = random(seed)
			const source = new MemorySource(structuredClone(FIELDS), IDS.slice(0, seed % 8).map((id, n) => ({ id, values: { name: id, n } })))
			let p = persist(source)
			const acts: string[] = []
			for (let n = 0; n < 40; n++) {
				acts.push(step(p.source, r, n))
				if (text() && text() !== whole(p.source)) throw new Error(`seed ${seed}, after ${acts.join(', ')}\n${text()}\n${whole(p.source)}`)
				// Closed and opened again: the first save goes by what was read.
				if (r() < 0.05) {
					p.stop()
					p = persist(new MemorySource(structuredClone(FIELDS), []))
				}
			}
			p.stop()
		}
	})

	it('hands `saveChanges` what differs between the two, and nothing when nothing does', async () => {
		vi.useFakeTimers()
		for (let seed = 1; seed <= 40; seed++) {
			localStorage.clear()
			const r = random(seed)
			let kept: Stored | null = null
			let calls: SavedChange[][] = []
			const store: SourceStore = { load: () => copy(kept), save: (_, saved) => void (kept = copy(saved) as Stored), saveChanges: (_, changes) => void calls.push(structuredClone(changes)) }
			const p = persist(new MemorySource(structuredClone(FIELDS), IDS.slice(0, 5).map((id, n) => ({ id, values: { name: id, n } }))), { store })
			await p.ready
			p.save()
			await vi.runAllTimersAsync()
			const now = (): SavedSource => ({ rows: structuredClone(p.source.data), fields: $state.snapshot(p.source.fields) as Field[], bodies: Object.fromEntries(Object.keys(p.source.bodies).map((id) => [id, copy(p.source.bodies[id])])), trash: structuredClone(p.source.trash) })
			let was = now()
			const acts: string[] = []
			for (let n = 0; n < 30; n++) {
				acts.push(step(p.source, r, n))
				if (r() < 0.3) continue
				await vi.runAllTimersAsync()
				const next = now()
				const want = changesOf(was, next)
				expect(calls, `seed ${seed}, after ${acts.join(', ')}`).toEqual(want.length ? [want] : [])
				calls = []
				was = next
			}
			p.stop()
			await vi.runAllTimersAsync()
		}
	})

	it('hands a store that takes everything a copy of its own', async () => {
		vi.useFakeTimers()
		const got: Stored[] = []
		let kept: Stored | null = null
		const store: SourceStore = { load: () => copy(kept), save: (_, saved) => (got.push(saved as Stored), void (kept = copy(saved) as Stored)) }
		const p = persist(new MemorySource(structuredClone(FIELDS), rows(3)), { store })
		await p.ready
		p.source.setBody('r0', page('one'))
		await vi.runAllTimersAsync()
		// A store that empties what it's handed.
		for (const r of got[0].rows) for (const f of Object.keys(r.values)) delete r.values[f]
		;(got[0].bodies!.r0 as { content: unknown[] }).content.length = 0
		got[0].fields!.length = 0
		p.source.write([{ row: 'r1', field: 'n', value: 5 }])
		await vi.runAllTimersAsync()
		expect(got).toHaveLength(2)
		expect(got[1].rows).toEqual(p.source.data)
		expect(got[1].bodies).toEqual({ r0: page('one') })
		expect(got[1].fields).toEqual(FIELDS)
	})

	it('opens what a save of everything would leave: a row in it twice, one that’s in the trash too, a missing list', () => {
		const at = { v: 1, at: 5, by: 'x' }
		const [a, b] = rows(2)
		for (const was of [
			{ ...at, rows: [a, b, { ...a, values: { n: 9 } }], fields: FIELDS },
			{ ...at, rows: [a, b], fields: FIELDS, trash: [{ row: a, at: 0, deleted: 1 }, { row: { id: 'gone', values: {} }, at: 0, deleted: 1 }], bodies: { gone: page('gone') } },
			{ ...at, rows: [a, b], bodies: { r1: page('one'), '7': page('of no row') } },
			{ v: 1, rows: [a, b] },
		]) {
			localStorage.setItem('app', JSON.stringify(was))
			const { source, stop } = persist(new MemorySource(structuredClone(FIELDS), []))
			source.write([{ row: 'r1', field: 'n', value: 7 }])
			expect(text()).toBe(whole(source))
			source.setBody('r1', page('two'))
			expect(text()).toBe(whole(source))
			stop()
		}
	})

	/** Letters of JSON made and read while `act` runs. */
	const work = (act: () => void) => {
		const [made, read] = [JSON.stringify, JSON.parse]
		let letters = 0
		const one = vi.spyOn(JSON, 'stringify').mockImplementation(((...a: Parameters<typeof made>) => {
			const t = made(...a)
			letters += t?.length ?? 0
			return t
		}) as typeof made)
		const two = vi.spyOn(JSON, 'parse').mockImplementation((t, f) => ((letters += t.length), read(t, f)))
		act()
		one.mockRestore()
		two.mockRestore()
		return letters
	}
	const FIELD_TEXT = JSON.stringify(FIELDS).length
	it('writes only the changed row’s text, however many rows there are', () => {
		for (const n of [20, 200, 2000]) {
			localStorage.clear()
			const { source } = persist(new MemorySource(structuredClone(FIELDS), rows(n)))
			source.bodies = Object.fromEntries(rows(n).map((r) => [r.id, page(`page of ${r.id}`)]))
			source.updateField('n', { name: 'Number' })
			const number = work(() => source.write([{ row: 'r7', field: 'n', value: 1 }]))
			const letter = work(() => source.setBody('r7', page('page of r7!')))
			expect(number, `a number in ${n} rows`).toBeLessThan(FIELD_TEXT + 600)
			expect(letter, `a letter in ${n} pages`).toBeLessThan(FIELD_TEXT + 600)
			expect(text()).toBe(whole(source))
		}
	})
	it('reads only the changed row and page of what another tab saved', () => {
		for (const n of [20, 200, 2000]) {
			localStorage.clear()
			const first = persist(new MemorySource(structuredClone(FIELDS), rows(n)))
			first.source.bodies = Object.fromEntries(rows(n).map((r) => [r.id, page(`page of ${r.id}`)]))
			first.source.updateField('n', { name: 'Number' })
			const other = persist(new MemorySource(structuredClone(FIELDS), []))
			told()
			// (The first text it hears of is read against the one it makes of what it has.)
			first.source.write([{ row: 'r3', field: 'n', value: -1 }])
			told()
			first.source.transact('Both', () => (first.source.write([{ row: 'r7', field: 'name', value: 'Theirs' }]), first.source.setBody('r7', page('theirs'))))
			expect(work(told), `${n} rows`).toBeLessThan(FIELD_TEXT + 600)
			expect(other.source.cell('r7', 'name').value).toBe('Theirs')
			expect(other.source.body('r7')).toEqual(page('theirs'))
			expect(other.source.data).toEqual(first.source.data)
			expect(other.unsaved).toBe(false)
			first.stop()
			other.stop()
		}
	})
	it('with `only`, writes nothing for a value it doesn’t keep', () => {
		const source = new MemorySource(structuredClone(FIELDS), rows(3))
		persist(source, { only: ['fav'] })
		source.write([{ row: 'r1', field: 'fav', value: true }])
		const was = text()
		const set = vi.spyOn(Storage.prototype, 'setItem')
		source.write([{ row: 'r1', field: 'name', value: 'Other' }])
		expect(set).not.toHaveBeenCalled()
		expect(text()).toBe(was)
		// What it does keep, and lists set from outside, are saved with the next change.
		source.write([{ row: 'r2', field: 'fav', value: true }])
		expect((JSON.parse(text()) as Stored).rows.map((r) => r.values.fav)).toEqual([true, true])
		source.bodies = { r0: page('put here') }
		source.write([{ row: 'r1', field: 'name', value: 'Another' }])
		expect((JSON.parse(text()) as Stored).bodies).toEqual({ r0: page('put here') })
		source.setBody('r0', page('typed'))
		expect((JSON.parse(text()) as Stored).bodies).toEqual({ r0: page('typed') })
	})
	it('with `only`, a save that failed isn’t taken for one that was kept', async () => {
		vi.useFakeTimers()
		let kept: Stored | null = null
		let fail = false
		const store: SourceStore = { load: () => copy(kept), save: (_, saved) => { if (fail) throw new Error('no'); kept = copy(saved) as Stored } }
		const p = persist(new MemorySource(structuredClone(FIELDS), rows(3)), { store, only: ['fav'] })
		await p.ready
		p.source.write([{ row: 'r1', field: 'fav', value: true }])
		await vi.advanceTimersByTimeAsync(400)
		fail = true
		p.source.write([{ row: 'r2', field: 'fav', value: true }])
		await vi.advanceTimersByTimeAsync(400)
		expect(p.unsaved).toBe(true)
		p.source.write([{ row: 'r2', field: 'name', value: 'Not kept' }])
		await vi.advanceTimersByTimeAsync(10)
		expect(p.unsaved).toBe(true)
		fail = false
		await vi.runAllTimersAsync()
		expect(kept!.rows.map((r) => r.id)).toEqual(['r1', 'r2'])
		expect(p.unsaved).toBe(false)
	})
})

/** Channels that tell each other at once (the real ones need real time). */
const channels = () => {
	const all = new Set<{ onmessage?: (e: { data: unknown }) => void }>()
	vi.stubGlobal(
		'BroadcastChannel',
		class {
			onmessage?: (e: { data: unknown }) => void
			constructor() {
				all.add(this)
			}
			postMessage(data: unknown) {
				for (const c of all) if (c !== this) c.onmessage?.({ data: structuredClone(data) })
			}
			close() {
				all.delete(this)
			}
		},
	)
}

describe('what an app changes in place, with no event', () => {
	const acts: Record<string, (s: MemorySource) => unknown> = {
		'a value': (s) => (s.data[1].values.name = 'mine'),
		'a list in a row': (s) => (s.data[1].values.tags as string[]).push('mine'),
		'a row in the list': (s) => (s.data[1] = { id: 'r1', values: { name: 'mine' } }),
		'a page': (s) => (s.bodies.r1 as ReturnType<typeof page>).content.push(page('mine').content[0]),
		'a page of its own': (s) => (s.bodies.r1 = page('mine')),
		'a page more': (s) => (s.bodies.r2 = page('mine')),
	}
	/** A save, and what's changed in place just before the next. */
	const opened = async (more: Partial<PersistOptions> = {}, act: (s: MemorySource) => unknown, before?: (s: MemorySource) => unknown) => {
		vi.useFakeTimers()
		const source = new MemorySource(structuredClone(FIELDS), rows(4).map((r) => ({ id: r.id, values: { ...r.values, tags: ['a'] } })))
		source.setBody('r1', page('one'))
		const p = persist(source, { saveAfter: 0, ...more })
		await p.ready
		before?.(source)
		source.write([{ row: 'r0', field: 'n', value: 1 }])
		await vi.advanceTimersByTimeAsync(2000)
		act(source)
		source.write([{ row: 'r0', field: 'n', value: 2 }])
		return { p, source }
	}
	const changes = (names = false) => {
		let kept = null as SavedSource | null
		let n = 0
		const store: SourceStore = {
			load: () => copy(kept),
			save: (_, all) => (n++, void (kept = copy(all as SavedSource))),
			saveChanges: (_, list) => (n++, void (kept = copy(withChanges(kept!, copy(list))))),
			// (With `saveOver` the tab knows what its first changes go over. Without, it reads everything before them, and finds what's changed in place then.)
			...(names && { version: () => (kept ? n : null), saveOver: (_, all, over) => (over === (kept ? n : null) ? ((kept = copy(all as SavedSource)), ++n) : null) }),
		}
		return { store, saved: () => JSON.stringify(kept) }
	}

	for (const [what, act] of Object.entries(acts)) {
		it(`${what} is saved a moment after the next save, and at once where the page goes, stops or asks`, async () => {
			await opened({}, act)
			await vi.advanceTimersByTimeAsync(1500)
			expect(text()).toContain('mine')
			for (const now of [() => window.dispatchEvent(new Event('pagehide')), (p: { stop(): void }) => p.stop(), (p: { flush(): unknown }) => p.flush(), (p: { save(): void }) => p.save()]) {
				localStorage.clear()
				const { p } = await opened({}, act)
				// (A list that isn't as this tab left it is gone over whole.)
				if (what !== 'a row in the list') expect(text()).not.toContain('mine')
				await now(p)
				expect(text()).toContain('mine')
			}
		})
		it(`${what} is told to a store the same way`, async () => {
			const later = changes()
			await opened({ store: later.store }, act)
			await vi.advanceTimersByTimeAsync(1500)
			expect(later.saved()).toContain('mine')
			localStorage.clear()
			const { store } = changes()
			await opened({ store }, act)
			await vi.advanceTimersByTimeAsync(10)
			// The store never hears of it again: the next visit has it from what this one left.
			store.saveChanges = store.save = () => new Promise(() => {})
			window.dispatchEvent(new Event('pagehide'))
			const next = new MemorySource(structuredClone(FIELDS), [])
			await persist(next, { store: { load: store.load, save: () => {} } }).ready
			expect(JSON.stringify([next.data, next.bodies])).toContain('mine')
		})
		it(`${what} is in what’s left where the page goes with a save to come, or on its way`, async () => {
			// (The tabs before go first: they leave something too.)
			const none = () => {
				for (const p of open.splice(0)) p.stop()
				localStorage.clear()
			}
			for (const wait of [100, 300])
				for (const go of [() => window.dispatchEvent(new Event('pagehide')), (p: { stop(): void }) => p.stop()]) {
					none()
					const { store } = changes()
					const { p } = await opened({ store, saveAfter: 200 }, act)
					store.saveChanges = store.save = () => new Promise(() => {})
					await vi.advanceTimersByTimeAsync(wait)
					go(p)
					const next = new MemorySource(structuredClone(FIELDS), [])
					await persist(next, { store: { load: store.load, save: () => {} } }).ready
					expect(JSON.stringify([next.data, next.bodies]), `${wait} ${go}`).toContain('mine')
				}
			// And where that's a save of everything.
			none()
			const { store } = changes()
			const { p, source } = await opened({ store }, () => {})
			await vi.advanceTimersByTimeAsync(2000)
			store.saveChanges = store.save = () => new Promise(() => {})
			source.write([{ row: 'r0', field: 'n', value: 3 }])
			p.save()
			await vi.advanceTimersByTimeAsync(10)
			act(source)
			source.write([{ row: 'r0', field: 'n', value: 4 }])
			window.dispatchEvent(new Event('pagehide'))
			const next = new MemorySource(structuredClone(FIELDS), [])
			await persist(next, { store: { load: store.load, save: () => {} } }).ready
			expect(JSON.stringify([next.data, next.bodies])).toContain('mine')
		})
	}

	it('stays where another tab saves next, whatever this one did before and since', async () => {
		vi.useFakeTimers()
		for (const before of ['opened', 'saved', 'took a save in'])
			for (const row of ['r0', 'r1'])
				for (const theirs of ['r1', 'r2'])
					for (const [saveAfter, wait] of [[0, 0], [0, 250], [200, 10]]) {
						for (const p of open.splice(0)) p.stop()
						localStorage.clear()
						persist(new MemorySource(structuredClone(FIELDS), rows(4))).save()
						const [mine, other] = [new MemorySource(structuredClone(FIELDS), []), new MemorySource(structuredClone(FIELDS), [])]
						await persist(mine, { saveAfter }).ready
						await persist(other, { saveAfter: 0 }).ready
						const settle = async () => {
							for (let n = 0; n < 2; n++) (await vi.advanceTimersByTimeAsync(3000), told())
						}
						if (before !== 'opened') (before === 'saved' ? mine : other).write([{ row: 'r1', field: 'n', value: 8 }])
						await settle()
						mine.data[1].values.name = 'mine'
						mine.write([{ row, field: 'n', value: 9 }])
						await vi.advanceTimersByTimeAsync(wait)
						other.write([{ row: theirs, field: 'more', value: 'theirs' }])
						await settle()
						const now = [text(), JSON.stringify(mine.data), JSON.stringify(other.data)]
						for (const has of ['mine', 'theirs', ':9']) expect(now.map((t) => t.includes(has)), `${has}: ${before}, ${row}, ${theirs}, ${saveAfter}, ${wait}`).toEqual([true, true, true])
					}
	})
	it('is found in the row that was saved, where another has taken its place since', () => {
		const of: SavedSource = { rows: rows(2), fields: FIELDS }
		const was = { of, rows: of.rows, text: textOf(1, of, { shipped: [], at: 0 })! }
		const now = { rows: [of.rows[0], { id: 'r1', values: { name: 'Row 1', n: 5 } }] }
		const found = () => [...changedInPlace(now, was, (id) => id === 'r1')].filter(Boolean)
		expect(found()).toEqual([])
		of.rows[1].values.name = 'mine'
		expect(found()).toEqual([{ row: 'r1', fields: ['name'], at: 1, was: rows(2)[1] }])
	})

	it('isn’t saved again as the page goes where the save on its way has it', async () => {
		const { store, saved } = changes()
		delete store.saveChanges
		const { p, source } = await opened({ store }, () => {})
		await vi.advanceTimersByTimeAsync(2000)
		const save = vi.fn(store.save)
		store.save = (key, all) => new Promise((done) => setTimeout(() => done(save(key, all)), 100))
		for (const n of [3, 4]) {
			source.write([{ row: 'r0', field: 'n', value: n }])
			p.save()
			await vi.advanceTimersByTimeAsync(10)
		}
		// Read by the second save, which waits for the first.
		acts['a value'](source)
		await vi.advanceTimersByTimeAsync(100)
		window.dispatchEvent(new Event('pagehide'))
		await vi.advanceTimersByTimeAsync(5000)
		expect(saved()).toContain('mine')
		expect(save).toHaveBeenCalledTimes(2)
	})
	it('that takes a row or page out of the source isn’t left as its deletion', async () => {
		const gone: ((s: MemorySource) => unknown)[] = [
			(s) => (s.data = s.data.filter((r) => r.id !== 'r1')),
			(s) => ((s.data = s.data.filter((r) => r.id !== 'r1')), (s.bodies = {})),
			(s) => (s.bodies = { r9: page('nobody’s') }),
			(s) => (s.trash = []),
		]
		for (const act of gone) {
			localStorage.clear()
			const { store } = changes()
			const { p } = await opened({ store }, act, (s) => s.removeRows(['r3']))
			store.saveChanges = store.save = () => new Promise(() => {})
			p.save()
			await vi.advanceTimersByTimeAsync(10)
			p.stop()
			const left = Object.entries(localStorage).flatMap(([k, v]) => (k.startsWith('app:unsaved') ? (JSON.parse(v as string) as { id: string; value: { row?: unknown } }[]) : []))
			expect(left.filter((c) => c.value.row === null || c.id === 'purged')).toEqual([])
			const next = new MemorySource(structuredClone(FIELDS), [])
			await persist(next, { store: { load: store.load, save: () => {} } }).ready
			expect([next.data, next.trash.map((t) => t.row)].map((l) => l.map((r) => r.id))).toEqual([['r0', 'r1', 'r2'], ['r3']])
			expect(next.bodies.r1).toEqual(page('one'))
		}
	})

	it('stays when another tab’s save comes in first', async () => {
		const { source } = await opened({}, acts['a value'])
		const theirs = JSON.parse(text()) as Stored & { at: number }
		localStorage.setItem('app', JSON.stringify({ ...theirs, rows: theirs.rows.map((r) => (r.id === 'r2' ? { id: 'r2', values: { ...r.values, name: 'theirs' } } : r)), at: theirs.at + 1, by: 'other', seen: { ...theirs.seen, other: theirs.at + 1 } }))
		told()
		await vi.advanceTimersByTimeAsync(3000)
		expect(source.data.map((r) => r.values.name)).toEqual(['Row 0', 'mine', 'theirs', 'Row 3'])
		expect(text()).toContain('mine')
		expect(text()).toContain('theirs')
	})

	it('stays when another tab changed the same row or page, or deleted it', async () => {
		const theirs = {
			changed: (s: SavedSource) => ((s.rows[1].values.n = 9), (s.bodies!.r1 = page('theirs'))),
			deleted: (s: SavedSource) => (s.rows.splice(1, 1), delete s.bodies!.r1),
		}
		for (const what of ['a value', 'a page'])
			for (const [they, act] of Object.entries(theirs))
				for (const way of ['localStorage', 'changes', 'versions']) {
					localStorage.clear()
					channels()
					const { store, saved } = changes(way === 'versions')
					const { p, source } = await opened(way === 'localStorage' ? {} : { store }, acts[what])
					await vi.advanceTimersByTimeAsync(10)
					const all = JSON.parse(way === 'localStorage' ? text() : saved()) as Stored & { at: number; by: string }
					act(all)
					all.seen = { ...all.seen, [all.by]: all.at }
					;[all.by, all.at] = ['other', all.at + 1]
					if (way === 'localStorage') localStorage.setItem('app', JSON.stringify(all))
					else await store.save('app', all)
					if (way === 'localStorage') told()
					else new BroadcastChannel('parasol:app').postMessage(all.at)
					await vi.advanceTimersByTimeAsync(3000)
					expect(JSON.stringify([source.data, source.bodies, p.copies.list]), `${what}, ${they}, ${way}`).toContain('mine')
					p.stop()
				}
	})

	it('is in what’s saved in the end, whatever two tabs and another device do meanwhile', async () => {
		vi.useFakeTimers()
		const fields: Field[] = [...FIELDS, { id: 'edited', name: 'Edited', type: 'date', auto: 'edited' }]
		const IDS5 = rows(5).map((x) => x.id)
		for (const way of ['localStorage', 'whole', 'changes', 'versions'])
			for (let seed = 1; seed <= RUNS; seed++) {
				localStorage.clear()
				channels()
				const r = random(seed)
				const pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)]
				const { store, saved } = changes(way === 'versions')
				if (way === 'whole') delete store.saveChanges
				const start = rows(5).map((x) => ({ id: x.id, values: { ...x.values, tags0: ['a'], tags1: ['a'] } }))
				const own = way === 'localStorage' ? {} : { store }
				// The first save is the last visit's.
				const last = persist(new MemorySource(structuredClone(fields), start), own)
				await last.ready
				last.source.setBody('r0', page('0'))
				last.source.setBody('r1', page('1'))
				await last.flush()
				last.stop()
				// (Two tabs take turns with a store that's handed everything, which this one has no lock for.)
				const tabs = [0, ...(way === 'whole' ? [] : [1])].map(() => persist(new MemorySource(structuredClone(fields), []), { saveAfter: 0, ...own }).source)
				await vi.advanceTimersByTimeAsync(1)
				// (A row that was read and not saved again since is what a change is told by, so one made in it doesn't show.)
				const settle = async (n: number) => {
					for (const s of tabs) {
						if (way === 'localStorage') told()
						s.write([{ row: 'r4', field: 'n', value: n }])
						await vi.advanceTimersByTimeAsync(1)
					}
				}
				await settle(-1)
				const has = () => (way === 'localStorage' ? text() : saved())
				const marks: string[] = []
				const acts: string[] = []
				for (let n = 0; n < 25; n++) {
					if (way === 'localStorage') told()
					const who = Math.floor(r() * tabs.length)
					const s = tabs[who]
					const act = pick(['value', 'list', 'page', 'write', 'write', 'write', 'rows', 'other', 'wait', 'wait'])
					acts.push(`${who} ${act}`)
					const row = pick(s.data.filter((x) => IDS5.includes(x.id)))
					if (['value', 'list', 'page'].includes(act)) marks.push(`mine${n}.`)
					// Each in a cell or page that nobody else writes.
					if (act === 'value') row.values[`m${n}`] = `mine${n}.`
					else if (act === 'list') (row.values[`tags${who}`] as string[]).push(`mine${n}.`)
					else if (act === 'page') (s.bodies[`r${who}`] as ReturnType<typeof page>).content.push(page(`mine${n}.`).content[0])
					if (act === 'rows')
						s.transact('Several', () => {
							const extra = s.data.filter((x) => !IDS5.includes(x.id))
							if (extra.length > 1 || (extra.length && r() < 0.5)) s.removeRows([pick(extra).id])
							else s.addRow(pick([0, 2]))
							// The page of a row whose values another tab may have changed.
							s.setBody(pick(['r2', 'r3']), page(`${n}`))
						})
					if (act === 'other') {
						const all = JSON.parse(has()) as Stored & { at: number; by: string }
						pick(all.rows).values.name = `other ${n}`
						if (r() < 0.6) all.seen = { ...all.seen, [all.by]: all.at }
						;[all.by, all.at] = ['other', all.at + 1]
						if (way === 'localStorage') localStorage.setItem('app', JSON.stringify(all))
						else await store.save('app', all)
						if (way !== 'localStorage' && r() < 0.7) new BroadcastChannel('parasol:app').postMessage(all.at)
						await vi.advanceTimersByTimeAsync(1)
						await settle(n)
					} else if (act !== 'wait' && act !== 'rows') s.write([{ row: pick(s.data).id, field: 'n', value: n }])
					await vi.advanceTimersByTimeAsync(act === 'wait' ? pick([100, 1100, 3000]) : 1)
				}
				await vi.advanceTimersByTimeAsync(5000)
				expect(marks.filter((m) => !has().includes(m)), `${way}, seed ${seed}: ${acts.join(', ')}`).toEqual([])
				for (const p of open.splice(0)) p.stop()
			}
	})

	it('with `only`, is saved after a change to what isn’t kept', async () => {
		await opened({ only: ['name', 'tags'] }, acts['a value'])
		await vi.advanceTimersByTimeAsync(1500)
		expect(text()).toContain('mine')
	})

	it('with `only`, what the app loads over it isn’t one: nothing of it is left as the page goes', async () => {
		vi.useFakeTimers()
		const { store } = changes()
		const source = new MemorySource(structuredClone(FIELDS), rows(4))
		await persist(source, { store, only: ['name'], saveAfter: 1000 }).ready
		source.write([{ row: 'r1', field: 'name', value: 'saved' }])
		source.setBody('r1', page('saved'))
		await vi.advanceTimersByTimeAsync(9000)
		// An older copy of both, from the app's own server.
		source.put({ id: 'r1', values: { name: 'older', n: 1 } })
		source.setBody('r1', page('older'), { outside: true })
		window.dispatchEvent(new Event('pagehide'))
		expect(Object.values(localStorage).join()).toBe('')
		// What's changed in place elsewhere still is one.
		source.data[2].values.name = 'mine'
		window.dispatchEvent(new Event('pagehide'))
		expect(Object.values(localStorage).join()).toMatch(/^(?!.*older).*mine/)
	})

	it('a page put in with no event is in the save of another one', () => {
		const source = new MemorySource(structuredClone(FIELDS), rows(4))
		persist(source)
		source.setBody('r1', page('one'))
		source.write([{ row: 'r0', field: 'n', value: 1 }])
		source.bodies.r3 = page('with no event')
		source.setBody('r2', page('two'))
		expect((JSON.parse(text()) as Stored).bodies).toEqual({ r1: page('one'), r2: page('two'), r3: page('with no event') })
	})

	it('and where there’s nothing, nothing more is saved', async () => {
		const set = vi.spyOn(Storage.prototype, 'setItem')
		const { source } = await opened({}, () => {})
		await vi.advanceTimersByTimeAsync(5000)
		window.dispatchEvent(new Event('pagehide'))
		source.setBody('r1', page('two'))
		await vi.advanceTimersByTimeAsync(5000)
		expect(set).toHaveBeenCalledTimes(3)
		set.mockRestore()
	})
})

describe('two tabs', () => {
	it('in localStorage hold what’s saved after each of them, whatever they do and hear', () => {
		for (let seed = 1; seed <= 60; seed++) {
			localStorage.clear()
			const r = random(seed)
			const start = IDS.slice(0, 1 + (seed % 6)).map((id, n) => ({ id, values: { name: id, n } }))
			const tabs = [0, 1].map(() => persist(new MemorySource(structuredClone(FIELDS), structuredClone(start))))
			const acts: string[] = []
			for (let n = 0; n < 30; n++) {
				const who = r() < 0.6 ? 0 : 1
				acts.push(`${who} ${step(tabs[who].source, r, n, JSON_VALUES)}`)
				// Told of it now, twice, or only of the next one.
				for (let k = Math.floor(r() * 3); k > 0; k--) told()
				if (!text() || r() < 0.3) continue
				told()
				const saved = JSON.parse(text()) as Stored
				for (const { source, unsaved } of tabs) {
					const why = `seed ${seed}, after ${acts.join(', ')}`
					expect(unsaved, why).toBe(false)
					expect(copy(source.data), why).toEqual(saved.rows)
					expect(copy(source.fields), why).toEqual(saved.fields)
					expect(copy(source.bodies), why).toEqual(saved.bodies ?? {})
					expect(copy(source.trash), why).toEqual(saved.trash ?? [])
				}
			}
			for (const t of tabs) t.stop()
		}
	})

	it('that deleted the same row a moment apart agree on when, and stop saving', () => {
		vi.useFakeTimers()
		const tabs = [0, 1].map(() => persist(new MemorySource(structuredClone(FIELDS), rows(3))))
		// (Neither hears of the other in time.)
		tabs[0].source.removeRows(['r1'])
		vi.advanceTimersByTime(10)
		tabs[1].source.removeRows(['r1'])
		const later = Date.now()
		told()
		const kept = text()
		for (let i = 0; i < 5; i++) {
			vi.advanceTimersByTime(1000)
			told()
		}
		expect(text()).toBe(kept)
		for (const { source } of tabs) expect(source.trash.map((t) => [t.row.id, t.deleted])).toEqual([['r1', later]])
	})

	it('saves what taking in another tab’s change made of a row, though nothing named it', () => {
		const fields = [...FIELDS, { id: 'ed', name: 'Edited', type: 'date', auto: 'edited' } as Field]
		const mine = persist(new MemorySource(structuredClone(fields), rows(3)))
		mine.source.updateField('n', { name: 'Number' })
		const saved = JSON.parse(text()) as Stored
		saved.rows[1].values.name = 'Theirs'
		localStorage.setItem('app', JSON.stringify({ ...saved, at: saved.at! + 1, by: 'elsewhere' }))
		// Heard of only as this tab saves next.
		mine.source.write([{ row: 'r2', field: 'n', value: 9 }])
		// (Its Last edited time, as the row came without one.)
		expect(mine.source.cell('r1', 'ed').value).toBeTruthy()
		expect((JSON.parse(text()) as Stored).rows).toEqual(copy(mine.source.data))
	})

	/** A store both tabs of a browser use, that takes as long as `wait` says. */
	const shared = () => {
		channels()
		const it = { kept: null as Stored | null, wait: 0, fail: false, loads: 0 }
		const pass = () => new Promise((done) => setTimeout(done, it.wait))
		const keep = async (now: () => Stored) => {
			await pass()
			if (it.fail) throw new Error('no')
			it.kept = copy(now())
		}
		const store: SourceStore = {
			load: async () => {
				it.loads++
				const now = copy(it.kept)
				await pass()
				return now
			},
			save: (_, saved) => keep(() => saved as Stored),
		}
		return { it, store }
	}
	it('a page another tab saved while this one’s save was on its way is in the next save', async () => {
		vi.useFakeTimers()
		const { it: s, store } = shared()
		const mine = persist(new MemorySource(structuredClone(FIELDS), rows(4)), { store })
		await vi.runAllTimersAsync()
		mine.source.setBody('r0', page('r0'))
		await vi.runAllTimersAsync()
		for (let wait = 0; wait < 40; wait += 3) {
			s.wait = 20
			// Someone else's save, told of as this tab's own is made.
			const theirs = copy(s.kept)!
			theirs.at! += 1
			theirs.by = `other ${wait}`
			theirs.bodies!.r2 = page(`theirs ${wait}`)
			theirs.rows[3].values.name = `Theirs ${wait}`
			s.kept = theirs
			new BroadcastChannel('parasol:app').postMessage(theirs.at)
			await vi.advanceTimersByTimeAsync(wait)
			mine.source.write([{ row: 'r1', field: 'n', value: wait }])
			await vi.advanceTimersByTimeAsync(300 + wait)
			mine.source.write([{ row: 'r1', field: 'name', value: `Mine ${wait}` }])
			await vi.runAllTimersAsync()
			expect([s.kept!.bodies!.r2, s.kept!.rows[3].values.name, s.kept!.rows[1].values], `after ${wait} ms`).toEqual([page(`theirs ${wait}`), `Theirs ${wait}`, { name: `Mine ${wait}`, n: wait }])
			expect(s.kept!.rows).toEqual(mine.source.data)
		}
	})
	it('a save that failed is no change of this tab’s once it’s through', async () => {
		vi.useFakeTimers()
		const { it: s, store } = shared()
		const mine = persist(new MemorySource(structuredClone(FIELDS), rows(3)), { store })
		await vi.runAllTimersAsync()
		mine.source.write([{ row: 'r0', field: 'n', value: 1 }])
		await vi.runAllTimersAsync()
		s.fail = true
		mine.source.write([{ row: 'r1', field: 'n', value: 5 }])
		await vi.advanceTimersByTimeAsync(400)
		expect(mine.unsaved).toBe(true)
		s.fail = false
		mine.source.write([{ row: 'r2', field: 'n', value: 6 }])
		await vi.runAllTimersAsync()
		expect(s.kept!.rows.map((r) => r.values.n)).toEqual([1, 5, 6])
		s.kept!.rows[1].values.n = 9
		s.kept = { ...s.kept!, at: s.kept!.at! + 1, by: 'other' }
		mine.source.write([{ row: 'r0', field: 'n', value: 2 }])
		await vi.runAllTimersAsync()
		expect(s.kept!.rows.map((r) => r.values.n)).toEqual([2, 9, 6])
		expect(mine.source.cell('r1', 'n').value).toBe(9)
	})
	it('after a save of everything, what another device saves next isn’t left as this tab’s own when the page goes', async () => {
		vi.useFakeTimers()
		const { it: s, store } = shared()
		// (With a row twice, nothing is held of what was saved.)
		const mine = persist(new MemorySource(structuredClone(FIELDS), [...rows(3), ...rows(3).slice(2)]), { store })
		await vi.runAllTimersAsync()
		mine.save()
		await vi.runAllTimersAsync()
		const theirs = copy(s.kept)!
		theirs.rows[1].values.name = 'Theirs'
		s.kept = { ...theirs, at: theirs.at! + 1, by: 'other' }
		new BroadcastChannel('parasol:app').postMessage(s.kept.at)
		await vi.runAllTimersAsync()
		expect(mine.source.cell('r1', 'name').value).toBe('Theirs')
		mine.source.write([{ row: 'r0', field: 'n', value: 7 }])
		window.dispatchEvent(new Event('pagehide'))
		const left = Object.entries(localStorage).join()
		expect(left).toContain('row:r0')
		expect(left).not.toContain('row:r1')
	})
	it('that has a row’s values in another order than what’s saved takes it for no change', async () => {
		vi.useFakeTimers()
		const mine = persist(new MemorySource(structuredClone(FIELDS), rows(3)))
		mine.source.write([{ row: 'r0', field: 'n', value: 1 }])
		const saved = JSON.parse(text()) as Stored
		saved.rows[1].values = { n: 7, name: 'Row 1' }
		localStorage.setItem('app', JSON.stringify({ ...saved, at: saved.at! + 1, by: 'other', seen: { [saved.by!]: saved.at } }))
		const set = vi.spyOn(Storage.prototype, 'setItem')
		told()
		expect(mine.source.cell('r1', 'n').value).toBe(7)
		await vi.advanceTimersByTimeAsync(10_000)
		window.dispatchEvent(new Event('pagehide'))
		expect(set).not.toHaveBeenCalled()
		mine.source.write([{ row: 'r2', field: 'n', value: 3 }])
		expect(set).toHaveBeenCalledTimes(1)
		expect(JSON.stringify((JSON.parse(text()) as Stored).rows)).toBe(JSON.stringify(mine.source.data))
		set.mockRestore()
	})
	it('never replaces what another device saved after a save of everything, in a store that checks versions', async () => {
		vi.useFakeTimers()
		const db = { kept: null as Stored | null, n: 0 }
		const over: unknown[] = []
		const store: SourceStore = {
			load: () => copy(db.kept),
			version: () => (db.kept ? db.n : null),
			save: (_, all) => (db.n++, void (db.kept = copy(all as Stored))),
			saveChanges: (_, list, save) => {
				over.push(save?.over)
				if (save?.over !== undefined && save.over !== db.n) return null
				db.kept = { ...copy(withChanges(db.kept!, copy(list))), v: 1, at: save!.at, by: save!.by }
				return ++db.n
			},
		}
		const { source, save } = persist(new MemorySource(structuredClone(FIELDS), rows(3)), { store })
		source.setBody('r1', page('one'))
		for (const again of [false, true]) {
			if (again) save()
			await vi.runAllTimersAsync()
			// Another device's words, which nobody tells this one of.
			const now = source.bodies.r1 as ReturnType<typeof page>
			db.kept!.bodies!.r1 = { type: 'doc', content: [...now.content, ...page(`theirs ${again}`).content] }
			db.kept!.rows[2].values.name = `Theirs ${again}`
			Object.assign(db.kept!, { at: db.kept!.at! + 1, by: 'elsewhere' })
			db.n++
			source.setBody('r1', { type: 'doc', content: [...page(`mine ${again}`).content, ...now.content] })
			await vi.runAllTimersAsync()
			expect(JSON.stringify(db.kept!.bodies!.r1), `${again}`).toMatch(new RegExp(`mine ${again}.*one.*theirs ${again}`))
			expect(db.kept!.rows[2].values.name).toBe(`Theirs ${again}`)
			source.write([{ row: 'r0', field: 'n', value: 8 }])
			await vi.runAllTimersAsync()
		}
		expect(over).not.toContain(undefined)
	})
	it('after signing out with a save on its way, a page that goes leaves nothing of it', async () => {
		vi.useFakeTimers()
		const { it: s, store } = shared()
		const save = store.save
		let sending = 0
		store.save = async (...all) => (sending++, await new Promise((done) => setTimeout(done, 60_000)), save(...all))
		store.remove = () => void (s.kept = null)
		const mine = persist(new MemorySource(structuredClone(FIELDS), rows(3)), { store })
		await vi.runAllTimersAsync()
		mine.source.setBody('r1', page('private'))
		mine.save()
		await vi.advanceTimersByTimeAsync(1000)
		expect(sending).toBe(1)
		mine.source.setBody('r1', page('more private'))
		void mine.clear()
		window.dispatchEvent(new Event('pagehide'))
		mine.stop()
		expect(Object.keys(localStorage)).toEqual([])
		await vi.runAllTimersAsync()
		expect([s.kept, Object.keys(localStorage)]).toEqual([null, []])
	})
	it('told five times at once, asks the store once', async () => {
		vi.useFakeTimers()
		const { it: s, store } = shared()
		const mine = persist(new MemorySource(structuredClone(FIELDS), rows(3)), { store })
		await vi.runAllTimersAsync()
		await vi.runAllTimersAsync()
		s.loads = 0
		const other = new BroadcastChannel('parasol:app')
		for (let n = 0; n < 5; n++) other.postMessage(n)
		await vi.runAllTimersAsync()
		expect(s.loads).toBe(1)
		other.postMessage(6)
		await vi.runAllTimersAsync()
		expect(s.loads).toBe(2)
		other.close()
	})
})

describe('a tab told what another saved', () => {
	/** Channels that tell each other at once, or as `way` says, and a store that counts how often it's asked. */
	const setUp = (way: () => number | null = () => 0) => {
		vi.useFakeTimers()
		const all = new Set<{ onmessage?: (e: { data: unknown }) => void }>()
		vi.stubGlobal(
			'BroadcastChannel',
			class {
				onmessage?: (e: { data: unknown }) => void
				constructor() {
					all.add(this)
				}
				postMessage(data: unknown) {
					for (const c of all) {
						const wait = c === this ? null : way()
						const got = structuredClone(data)
						if (wait !== null) setTimeout(() => all.has(c) && c.onmessage?.({ data: got }), wait)
					}
				}
				close() {
					all.delete(this)
				}
			},
		)
		const lines = new Map<string, Promise<unknown>>()
		vi.stubGlobal('navigator', {
			locks: {
				request: (name: string, work: () => Promise<unknown>) => {
					const mine = (lines.get(name) ?? Promise.resolve()).then(work)
					lines.set(name, mine.catch(() => {}))
					return mine
				},
			},
		})
		const it = { kept: null as Stored | null, loads: 0 }
		const tab = async (start: MemoryRow[]) => {
			const store: SourceStore = {
				load: () => (it.loads++, copy(it.kept)),
				save: (_, saved) => void (it.kept = copy(saved as Stored)),
			}
			const p = persist(new MemorySource(structuredClone(FIELDS), structuredClone(start)), { store })
			await vi.runAllTimersAsync()
			return p
		}
		return { it, tab }
	}
	const shows = ({ source }: { source: MemorySource }) => copy({ rows: source.data, fields: source.fields, bodies: source.bodies, trash: source.trash })
	const has = (saved: Stored) => ({ rows: saved.rows, fields: saved.fields, bodies: saved.bodies ?? {}, trash: saved.trash ?? [] })

	it('shows it without asking the store, whatever it was', async () => {
		const { it: s, tab } = setUp()
		const mine = await tab(rows(6))
		mine.source.setBody('r0', page('first'))
		await vi.runAllTimersAsync()
		const other = await tab([])
		// The first time it asks: its rows are the ones it read, so it can't tell whether the app changed one in place.
		mine.source.write([{ row: 'r1', field: 'n', value: 6 }])
		s.loads = 0
		await vi.runAllTimersAsync()
		expect(s.loads).toBe(2)
		const acts: Record<string, () => unknown> = {
			'a number': () => mine.source.write([{ row: 'r1', field: 'n', value: 7 }]),
			'a page': () => mine.source.setBody('r0', page('second')),
			'a page that’s new': () => mine.source.setBody('r2', page('new')),
			'a page taken away': () => mine.source.setBody('r2', null),
			'a new row': () => mine.source.addRow(2),
			'a row’s place': () => mine.source.moveRows(['r1'], 5),
			'a row deleted': () => mine.source.removeRows(['r0']),
			'and gone for good': () => mine.source.purgeRows(['r0']),
			'a property': () => mine.source.updateField('n', { name: 'Number' }),
			undo: () => mine.source.undo(),
		}
		for (const [what, act] of Object.entries(acts)) {
			s.loads = 0
			act()
			await vi.runAllTimersAsync()
			// (The one is this tab’s own, before its save.)
			expect(s.loads, what).toBe(1)
			expect(shows(other), what).toEqual(has(s.kept!))
			expect(shows(mine), what).toEqual(has(s.kept!))
		}
		// And back: what the other tab changes is over the very save it was told of.
		s.loads = 0
		other.source.write([{ row: 'r3', field: 'name', value: 'From the other' }])
		await vi.runAllTimersAsync()
		expect([s.loads, mine.source.cell('r3', 'name').value]).toEqual([1, 'From the other'])
	})
	it('told late of a save it has from the store already, asks for nothing', async () => {
		let wait = 0
		const { it: s, tab } = setUp(() => wait)
		const mine = await tab(rows(4))
		mine.source.write([{ row: 'r1', field: 'n', value: 1 }])
		await vi.runAllTimersAsync()
		const other = await tab([])
		mine.source.write([{ row: 'r1', field: 'n', value: 2 }])
		await vi.runAllTimersAsync()
		wait = 3000
		mine.source.write([{ row: 'r1', field: 'n', value: 3 }])
		await vi.advanceTimersByTimeAsync(1000)
		// Its own save reads the store first, and has the other's in it.
		other.source.write([{ row: 'r2', field: 'n', value: 4 }])
		await vi.advanceTimersByTimeAsync(1500)
		expect(other.source.cell('r1', 'n').value).toBe(3)
		s.loads = 0
		await vi.advanceTimersByTimeAsync(1000)
		expect(s.loads).toBe(0)
		await vi.runAllTimersAsync()
		expect([shows(mine), shows(other)]).toEqual([has(s.kept!), has(s.kept!)])
	})
	it('asks the store where it missed one, or something else was saved in between', async () => {
		let lost = false
		const { it: s, tab } = setUp(() => (lost ? null : 0))
		const mine = await tab(rows(4))
		const type = async (value: Value, row = 'r1') => {
			mine.source.write([{ row, field: 'n', value }])
			s.loads = 0
			await vi.runAllTimersAsync()
			return s.loads
		}
		await type(1)
		const other = await tab([])
		expect(await type(1)).toBe(2)
		expect(await type(2)).toBe(1)
		lost = true
		await type(3, 'r2')
		lost = false
		expect(await type(4)).toBe(2)
		expect(shows(other)).toEqual(has(s.kept!))
		// Another device's save.
		s.kept = { ...copy(s.kept!), at: s.kept!.at! + 1, by: 'elsewhere' }
		s.kept.rows[3].values.name = 'Elsewhere'
		expect(await type(5)).toBe(2)
		expect(shows(other)).toEqual(has(s.kept!))
		expect(other.source.cell('r3', 'name').value).toBe('Elsewhere')
		// A value the store has no word for: what it made of it.
		expect(await type(NaN)).toBe(2)
		expect(other.source.cell('r1', 'n').value).toBe(null)
	})
	it('has what was changed in place too, with no event, and doesn’t save over it', async () => {
		for (const when of ['since it was opened', 'after a save', 'after another tab’s save']) {
			const { it: s, tab } = setUp()
			const first = await tab(rows(4))
			first.source.write([{ row: 'r0', field: 'n', value: 1 }])
			await vi.runAllTimersAsync()
			const [mine, other] = [await tab([]), await tab([])]
			const from = when === 'after a save' ? mine : other
			if (when !== 'since it was opened') from.source.write([{ row: 'r0', field: 'n', value: 2 }])
			await vi.runAllTimersAsync()
			mine.source.data[2].values.name = 'mine'
			mine.source.write([{ row: 'r0', field: 'n', value: 3 }])
			await vi.advanceTimersByTimeAsync(400)
			other.source.write([{ row: 'r1', field: 'n', value: 4 }])
			await vi.runAllTimersAsync()
			expect(s.kept!.rows[2].values.name, when).toBe('mine')
			for (const t of [first, mine, other]) expect(shows(t), when).toEqual(has(s.kept!))
			for (const p of open.splice(0)) p.stop()
			localStorage.clear()
		}
	})
	it('loses nothing three tabs type, when messages are lost, late and out of turn', async () => {
		for (let seed = 1; seed <= 25; seed++) {
			const r = random(seed)
			let calm = false
			const { it: s, tab } = setUp(() => (calm ? 0 : r() < 0.25 ? null : Math.floor(r() * 900)))
			const tabs = [await tab(rows(6)), await tab(rows(6)), await tab(rows(6))]
			// (A row that was read and not saved again since is what a change is told by, so one made in it doesn't show.)
			for (const { source } of tabs) {
				source.write([{ row: 'r2', field: 'n', value: 0 }])
				await vi.runAllTimersAsync()
			}
			const typed: Record<string, Value> = {}
			const pages: Record<string, unknown> = {}
			for (let n = 0; n < 25; n++) {
				const who = Math.floor(r() * 3)
				const { source } = tabs[who]
				const act = r()
				// Each to its own: a column of every row, a page, and rows it adds.
				const field = ['name', 'n', 'fav'][who]
				if (act < 0.5) {
					const row = `r${Math.floor(r() * 6)}`
					source.write([{ row, field, value: n }])
					typed[`${row} ${field}`] = n
				} else if (act < 0.6) {
					// In place, with the change of another row that has it saved.
					source.data.find((x) => x.id === 'r2')!.values[`mark ${n}`] = n
					typed[`r2 mark ${n}`] = n
					source.write([{ row: 'r4', field, value: n }])
					typed[`r4 ${field}`] = n
				} else if (act < 0.7) source.setBody(`r${who}`, (pages[`r${who}`] = page(`${who} ${n}`)))
				else if (act < 0.8) {
					source.put([{ id: `new ${n}`, values: { [field]: n } }])
					typed[`new ${n} ${field}`] = n
				}
				await vi.advanceTimersByTimeAsync(Math.floor(r() * 700))
			}
			// The last save, which every tab hears of.
			await vi.runAllTimersAsync()
			calm = true
			tabs[0].source.write([{ row: 'r5', field: 'name', value: (typed['r5 name'] = 'last') }])
			await vi.runAllTimersAsync()
			const saved = new Map(s.kept!.rows.map((x) => [x.id, x.values]))
			const why = `seed ${seed}`
			for (const [at, value] of Object.entries(typed)) {
				const [, row, field] = /^(new \d+|r\d) (.*)$/.exec(at)!
				expect(saved.get(row)?.[field], `${why}: ${at}`).toEqual(value)
			}
			for (const [row, body] of Object.entries(pages)) expect(s.kept!.bodies?.[row], why).toEqual(body)
			for (const t of tabs) expect(shows(t), why).toEqual(has(s.kept!))
			for (const p of open.splice(0)) p.stop()
			localStorage.clear()
		}
	}, 30_000)
})

describe('another tab’s text, read by where it differs', () => {
	/** `now` is `was` with some rows, pages and lists changed, as another tab would save it. */
	const changed = (was: SavedSource, r: () => number): SavedSource => {
		const now = copy(was)
		const pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)]
		for (let k = Math.floor(r() * 4); k > 0; k--) {
			const kind = r()
			if (kind < 0.5) pick(now.rows).values[pick(['name', 'n'])] = pick(['x', '","n":1}', '{"id":"a","values":{}},', 5, '😀'])
			else if (kind < 0.9) now.bodies![pick(Object.keys(now.bodies!))] = page(pick(['', '"},"b":{', 'words', '😀']))
			else if (kind < 0.93) now.rows.splice(Math.floor(r() * now.rows.length), 1)
			else if (kind < 0.96) now.rows.push({ id: 'new', values: {} })
			else if (kind < 0.98) delete now.bodies![Object.keys(now.bodies!)[0]]
			else now.fields![0].name = 'Other'
		}
		return now
	}
	it('is what reading it whole gives, or is left to that', () => {
		let parts = 0
		for (let seed = 1; seed <= 3000; seed++) {
			const r = random(seed)
			const was: SavedSource = copy({ rows: rows(2 + Math.floor(r() * 6)), fields: FIELDS, bodies: Object.fromEntries(['r0', 'r1', '7', 'gone'].map((id) => [id, page(`of ${id}`)])), trash: r() < 0.5 ? [{ row: { id: 'gone', values: {} }, at: 0, deleted: 1 }] : [] })
			const now = changed(was, r)
			const [a, b] = [textOf(1, was, { shipped: ['name'], at: 1 })!, textOf(1, now, { shipped: ['name'], at: 2, by: 'x' })!]
			const got = readAgain(a, was, b.text)
			if (!got) continue
			parts++
			const { v: _, at, by, shipped, ...saved } = JSON.parse(b.text) as Stored
			expect({ ...got.saved, trash: got.saved.trash!.length ? got.saved.trash : undefined }, `seed ${seed}`).toEqual({ trash: undefined, ...saved })
			expect(got.rest).toEqual({ at, by, shipped })
			expect(got.text).toEqual(b)
			// What didn't change is what was held, not another copy of it.
			for (const [i, row] of got.saved.rows.entries()) if (JSON.stringify(row) === JSON.stringify(was.rows[i]) && got.saved.rows.length > 3 && JSON.stringify(now.rows) === JSON.stringify(was.rows)) expect(row).toBe(was.rows[i])
		}
		expect(parts).toBeGreaterThan(1500)
	})
	it('leaves text that’s written another way to be read whole', () => {
		const was: SavedSource = copy({ rows: rows(5), fields: FIELDS, bodies: { r0: page('a'), r1: page('b'), r2: page('c') } })
		const a = textOf(1, was, { shipped: ['name'], at: 1 })!
		for (const now of [a.text.replace('"Row 1"', '"Other 1" ').replace('"Row 2"', '"Other 2"'), a.text.replace('"text":"a"', '"text": "x"').replace('"text":"b"', '"text":"y"')]) expect(readAgain(a, was, now)).toBe(null)
	})
})

describe('where the rows went', () => {
	it('is told the same as looking each one up', () => {
		for (let seed = 1; seed <= 3000; seed++) {
			const r = random(seed)
			const was = rows(Math.floor(r() * 8))
			const now = was.filter(() => r() < 0.85).map((x) => (r() < 0.2 ? { ...x } : x))
			if (r() < 0.4) now.sort(() => r() - 0.5)
			while (r() < 0.3) now.splice(Math.floor(r() * (now.length + 1)), 0, { id: `new ${now.length}`, values: {} })
			const got = movesOf(was, now)!
			const from = now.map((x) => was.findIndex((o) => o.id === x.id))
			expect(got.from ?? was.map((_, i) => i), `seed ${seed}`).toEqual(from)
			expect(got.changed).toEqual(now.flatMap((x, i) => (was[from[i]] === x ? [] : [i])))
			expect([...got.gone].sort((a, b) => a - b)).toEqual(was.flatMap((x, i) => (now.some((o) => o.id === x.id) ? [] : [i])))
		}
		expect(movesOf(rows(1), [...rows(2), rows(2)[1]])).toBe(null)
	})
})
