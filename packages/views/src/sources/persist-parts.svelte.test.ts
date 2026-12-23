// persistSource saves only what changed since the last save: the text it keeps is the one a save of everything would give,
// whatever changed in between, and the work doesn't grow with the rows that didn't change.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Field, Value } from '../core/model'
import { MemorySource, type MemoryRow } from './memory.svelte'
import { persistSource, type PersistOptions, type SavedChange, type SourceStore } from './persist.svelte'
import { changesOf, type SavedSource, type Stored } from './saved-source'
import { movesOf, readAgain, textOf } from './saved-parts'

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
