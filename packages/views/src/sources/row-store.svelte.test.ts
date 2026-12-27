// The ready-made store that keeps each row under its own key: what it keeps is what the changes say, `loadSince` leads
// from any version to the last, and persistSource writes and reads only what changed with it. Then devices that save at the same
// moment, over it and over a store of one value with `saveOver`: none writes over another.
import { isDeepStrictEqual } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Field } from '../core/model'
import { MemorySource, type MemoryRow } from './memory.svelte'
import { persistSource, type PersistedSource, type SavedChange, type SavedSource, type SourceStore } from './persist.svelte'
import { rowStore, type Entries } from './row-store'
import { withChanges, type Stored } from './saved-source'

/** `RUNS=2000` looks further. */
const RUNS = Number((globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env.RUNS ?? 40)
const random = (seed: number) => (n: number) => (seed = (seed * 48271) % 2147483647) % n
const copy = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)))
const page = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
]

const first = (): Stored => ({ v: 3, rows: ['a', 'b', 'c'].map((id) => ({ id, values: { name: id } })), fields: FIELDS, bodies: { a: page('a') }, shipped: ['name'], at: 5, by: 'tab', seen: { tab: 5 } })
/** A database with one table, `key` and `value`: `all` is what's in it. */
const table = (before: () => unknown = () => {}) => {
	const db = {
		all: new Map<string, string>(),
		written: [] as string[],
		read: 0,
		async transact<T>(work: (e: Entries) => Promise<T>): Promise<T> {
			await before()
			const next = new Map(db.all)
			const wrote: string[] = []
			const parsed = (s: string | undefined) => (s === undefined ? undefined : ((db.read += s.length), JSON.parse(s)))
			const out = await work({
				get: async (k) => parsed(next.get(k)),
				list: async (p) => [...next].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k, parsed(v)] as const),
				put: async (k, v) => (wrote.push(k), void next.set(k, JSON.stringify(v))),
				delete: async (k) => (next.has(k) && wrote.push(k), void next.delete(k)),
			})
			db.all = next
			db.written.push(...wrote)
			return out
		},
	}
	return db
}
/** What's saved, however it's written down. */
const plain = (s: unknown) => {
	const { rows, fields, bodies = {}, trash = [] } = s as SavedSource
	return copy({ rows, fields, bodies: Object.fromEntries(Object.entries(bodies).sort(([a], [b]) => (a < b ? -1 : 1))), trash })
}

const open: { stop(): void }[] = []
beforeEach(() => {
	localStorage.clear()
	vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
	for (const p of open.splice(0)) p.stop()
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
	vi.useRealTimers()
})

describe('rowStore', () => {
	const change = (r: (n: number) => number, s: SavedSource): SavedChange[] => {
		const id = `${['a', 'b', 'c', 'd', '1', '__proto__', 'x/row/y'][r(7)]}`
		const here = s.rows.some((o) => o.id === id)
		const ids = s.rows.map((o) => o.id)
		const kind = r(8)
		if (kind < 4) return [{ type: 'row', id, values: r(5) ? { [['n', 'name', '__proto__', 'constructor'][r(4)]]: r(50) } : {}, unset: r(4) ? [] : ['n'], ...(r(3) ? {} : { body: r(3) ? page(`p${r(99)}`) : null }) }, ...(here ? [] : [{ type: 'order' as const, order: [id, ...ids] }])]
		if (kind === 4 && here) return [{ type: 'remove', id }, { type: 'order', order: ids.filter((o) => o !== id) }, ...(r(2) ? [{ type: 'trash' as const, trash: [{ row: s.rows.find((o) => o.id === id)!, at: 0, deleted: 1 }, ...(s.trash ?? [])] }] : [])]
		if (kind === 5) return [{ type: 'trash', trash: (s.trash ?? []).slice(r(3)) }]
		if (kind === 6) return [{ type: 'fields', fields: [FIELDS[0], { ...FIELDS[1], name: `N${r(9)}` }] }]
		return [{ type: 'order', order: ids.toReversed() }]
	}
	it('has what the changes make of the first save, and tells from any version what changed since', async () => {
		for (let seed = 1; seed <= RUNS; seed++) {
			const r = random(seed)
			const db = table()
			const store = rowStore(db)
			expect([await store.load('k'), await store.version('k')]).toEqual([null, null])
			await store.save('k', first())
			let now: SavedSource = first()
			const been = [{ version: (await store.version('k'))!, state: now }]
			for (let i = 0; i < 25; i++) {
				const changes = Array.from({ length: 1 + r(3) }).reduce<SavedChange[]>((out) => [...out, ...change(r, withChanges(now, out))], [])
				await store.saveChanges('k', copy(changes), { at: 10 + i, by: `t${i}` })
				now = withChanges(now, changes)
				const version = (await store.version('k'))!
				expect(been.map((b) => b.version)).not.toContain(version)
				been.push({ version, state: now })
				const loaded = (await store.load('k')) as Stored
				expect(plain(loaded), `seed ${seed}, change ${i}`).toEqual(plain(now))
				expect(loaded).toMatchObject({ v: 3, shipped: ['name'], at: 10 + i, by: `t${i}` })
				const from = been[r(been.length)]
				const since = (await store.loadSince('k', from.version))!
				expect(since.version).toBe(version)
				expect(plain(withChanges(from.state, since.changes)), `seed ${seed}, change ${i}`).toEqual(plain(now))
			}
		}
	})
	it('keeps nothing of a save that fails, and goes on after it', async () => {
		const db = table()
		const store = rowStore({
			transact: (work) =>
				db.transact(async (e) => work({ ...e, put: (k, v) => { if (JSON.stringify(v).includes('no room')) throw new Error('full'); return e.put(k, v) } })),
		})
		await store.save('k', first())
		const was = new Map(db.all)
		await expect(store.saveChanges('k', [{ type: 'row', id: 'a', values: { n: 1 }, unset: [] }, { type: 'row', id: 'b', values: { name: 'no room' }, unset: [] }])).rejects.toThrow('full')
		expect(db.all).toEqual(was)
		await store.saveChanges('k', [{ type: 'row', id: 'a', values: { n: 2 }, unset: [] }])
		expect(((await store.load('k')) as Stored).rows[0].values).toEqual({ name: 'a', n: 2 })
	})
	it('leaves what a database handed over as it is, in case the save fails', async () => {
		// One that keeps objects, not text, and hands out its own.
		let all = new Map<string, unknown>()
		let full = false
		const store = rowStore({
			async transact(work) {
				const next = new Map(all)
				const put = (k: string, v: unknown) => {
					if (full) throw new Error('full')
					next.set(k, v)
				}
				const out = await work({ get: (k) => next.get(k), list: (p) => [...next].filter(([k]) => k.startsWith(p)), put, delete: (k) => next.delete(k) })
				all = next
				return out
			},
		})
		await store.save('k', { ...first(), settings: {} } as Stored)
		const was = structuredClone(all)
		full = true
		for (const change of [
			{ type: 'settings', settings: { name: { width: 90 } } },
			{ type: 'row', id: 'a', values: { n: 1 }, unset: ['name'], body: page('b') },
			{ type: 'remove', id: 'b' },
			{ type: 'order', order: ['b', 'a'] },
			{ type: 'trash', trash: [] },
		] as SavedChange[]) {
			await expect(store.saveChanges('k', [change])).rejects.toThrow('full')
			expect(all, change.type).toEqual(was)
		}
	})
	it('saves over the version it was told of and no other', async () => {
		const store = rowStore(table())
		const one = await store.saveOver('k', first(), null)
		expect(one).toBe(await store.version('k'))
		expect(await store.saveOver('k', { ...first(), rows: [] }, null)).toBe(null)
		await store.saveChanges('k', [{ type: 'row', id: 'a', values: { n: 2 }, unset: [] }])
		expect(await store.saveOver('k', { ...first(), rows: [] }, one)).toBe(null)
		expect(((await store.load('k')) as Stored).rows).toHaveLength(3)
		expect(await store.saveOver('k', { ...first(), rows: [] }, await store.version('k'))).not.toBe(null)
		expect(((await store.load('k')) as Stored).rows).toHaveLength(0)
	})
	it('refuses changes to what someone changed since the version they were made over, and those alone', async () => {
		const row = (id: string, values: Record<string, number>, more = {}): SavedChange => ({ type: 'row', id, values, unset: [], ...more })
		const theirs: SavedChange[][] = [
			[row('a', { n: 1 })],
			[{ ...row('a', {}), unset: ['n'] } as SavedChange],
			[row('a', {}, { body: page('theirs') })],
			[{ type: 'remove', id: 'a' }, { type: 'order', order: ['b', 'c'] }, { type: 'trash', trash: [{ row: { id: 'a', values: { name: 'a' } }, at: 0, deleted: 9 }] }],
			[{ type: 'fields', fields: [FIELDS[0]] }],
		]
		const mine: [SavedChange, boolean[]][] = [
			[row('a', { n: 2 }), [true, true, false, true, false]],
			[row('a', { name: 2 }), [false, false, false, true, false]],
			[row('a', {}, { body: null }), [false, false, true, true, false]],
			[row('b', { n: 2 }), [false, false, false, false, false]],
			[{ type: 'remove', id: 'a' }, [true, true, true, true, false]],
			[{ type: 'remove', id: 'b' }, [false, false, false, false, false]],
			[{ type: 'order', order: ['c', 'b', 'a'] }, [false, false, false, true, false]],
			[{ type: 'trash', trash: [] }, [false, false, false, true, false]],
			[{ type: 'fields', fields: FIELDS }, [false, false, false, false, true]],
		]
		for (const [change, refused] of mine)
			for (const [i, other] of theirs.entries()) {
				const db = table()
				const store = rowStore(db)
				await store.save('k', first())
				const over = (await store.version('k'))!
				const next = await store.saveChanges('k', other, { at: 6, by: 'they', over })
				expect(next).toBe(await store.version('k'))
				const was = new Map(db.all)
				const answer = await store.saveChanges('k', [row('c', { n: 3 }), change], { at: 7, by: 'me', over })
				expect([answer, isDeepStrictEqual(db.all, was)], `${JSON.stringify(change)} after ${JSON.stringify(other)}`).toEqual(refused[i] ? [null, true] : [undefined, false])
				// Without a version, or with the last one, it's kept.
				expect(await store.saveChanges('k', [change], { at: 8, by: 'me' })).toBeUndefined()
				expect(await store.saveChanges('k', [change], { at: 8, by: 'me', over: (await store.version('k'))! })).toBe(await store.version('k'))
				// One the log doesn't reach, or of another life of the store: nobody can tell.
				for (const lost of ['other.1', `${String(over).split('.')[0]}.99`]) expect(await store.saveChanges('k', [row('b', { n: 1 })], { at: 9, by: 'me', over: lost })).toBeNull()
			}
	})
	it('tells nothing from a version it can’t go on from', async () => {
		const db = table()
		const store = rowStore(db)
		await store.save('k', first())
		const old = (await store.version('k'))!
		await store.saveChanges('k', [{ type: 'row', id: 'a', values: { n: 1 }, unset: [] }])
		const one = (await store.version('k'))!
		for (let n = 0; n < 200; n++) await store.saveChanges('k', [{ type: 'row', id: 'a', values: { n }, unset: [] }])
		expect(await store.loadSince('k', old)).toBe(null)
		expect((await store.loadSince('k', one))!.changes).toEqual([{ type: 'row', id: 'a', values: { n: 199 }, unset: [] }])
		// (The log doesn't grow past those.)
		expect([...db.all.keys()].filter((k) => k.startsWith('k/log/'))).toHaveLength(200)
		await store.saveChanges('k', Array.from({ length: 501 }, (_, i): SavedChange => ({ type: 'row', id: `r${i}`, values: { n: i }, unset: [] })))
		expect(await store.loadSince('k', one)).toBe(null)
		const last = (await store.version('k'))!
		// Emptied and begun again: the same number of saves isn't the same version.
		await store.remove('k')
		expect([db.all.size, await store.version('k'), await store.loadSince('k', last)]).toEqual([0, null, null])
		await store.save('k', first())
		await store.saveChanges('k', [{ type: 'row', id: 'a', values: { n: 1 }, unset: [] }])
		expect(await store.version('k')).not.toBe(one)
		expect(await store.loadSince('k', one)).toBe(null)
		for (const odd of ['', 'x', 7, NaN, `${await store.version('k')}9`]) expect(await store.loadSince('k', odd)).toBe(null)
	})
	it('does one thing at a time, in the order asked', async () => {
		const db = table(() => new Promise((r) => setTimeout(r, Math.random() * 3)))
		const store = rowStore(db)
		void store.save('k', first())
		for (let n = 1; n < 9; n++) void store.saveChanges('k', [{ type: 'row', id: 'a', values: { n }, unset: [] }])
		expect(((await store.load('k')) as Stored).rows[0].values.n).toBe(8)
	})
	it('keeps keys apart, whatever they’re called', async () => {
		const db = table()
		const store = rowStore(db)
		const keys = ['a', 'a/row/b', 'a%2Frow%2Fb', 'a/', '']
		for (const [i, k] of keys.entries()) await store.save(k, { v: 1, rows: [{ id: k, values: { n: i } }], fields: FIELDS })
		for (const [i, k] of keys.entries()) expect(((await store.load(k)) as Stored).rows).toEqual([{ id: k, values: { n: i } }])
		await store.remove('a')
		expect(await store.load('a')).toBe(null)
		for (const [i, k] of keys.entries()) if (i) expect(((await store.load(k)) as Stored).rows).toEqual([{ id: k, values: { n: i } }])
	})
})

const rows = (n: number): MemoryRow[] => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}`, n: i } }))
const visit = async (store: SourceStore, seed: MemoryRow[] = [], saveAfter = 0) => {
	const p = persistSource(new MemorySource(structuredClone(FIELDS), seed, { raw: true }), { key: 'app', store, saveAfter })
	open.push(p)
	await p.ready
	return p
}
const saved = (p: PersistedSource<MemorySource>) => vi.waitFor(() => expect(p.unsaved).toBe(false))

describe('persistSource over a rowStore', () => {
	it('writes the rows and pages that changed, however many there are', async () => {
		const wrote = async (n: number) => {
			const db = table()
			const store = rowStore(db)
			await store.save('app', { v: 1, rows: rows(n), fields: FIELDS, bodies: Object.fromEntries(rows(n).map((r) => [r.id, page(r.id)])) })
			const p = await visit(store)
			const out: Record<string, string[]> = {}
			const step = async (name: string, act: () => void) => {
				db.written = []
				db.read = 0
				act()
				await saved(p)
				out[name] = [...db.written.map((k) => k.replace(/\/log\/.*/, '/log')), String(db.read < 500)]
			}
			await step('a number', () => p.source.write([{ row: 'r1', field: 'n', value: -1 }]))
			await step('a page', () => p.source.setBody('r2', page('typed')))
			await step('a property', () => p.source.updateField('n', { name: 'Count' }))
			await step('a row', () => p.source.moveRows(['r1'], 0))
			expect(plain(await store.load('app'))).toEqual(plain({ rows: p.source.data, fields: p.source.fields, bodies: p.source.bodies }))
			return out
		}
		const few = await wrote(5)
		expect(few).toEqual({
			'a number': ['app/row/r1', 'app/log', 'app/about', 'true'],
			'a page': ['app/row/r2', 'app/page/r2', 'app/log', 'app/about', 'true'],
			'a property': ['app/fields', 'app/log', 'app/about', 'true'],
			'a row': ['app/order', 'app/log', 'app/about', 'true'],
		})
		expect(await wrote(500)).toEqual(few)
	})
	it('shows what another tab saved, reading only that', async () => {
		const db = table()
		const store = rowStore(db)
		const [load, since] = [vi.spyOn(store, 'load'), vi.spyOn(store, 'loadSince')]
		await store.save('app', { v: 1, rows: rows(300), fields: FIELDS, bodies: { r1: page('one') } })
		const [a, b] = [await visit(store), await visit(store)]
		load.mockClear()
		const agree = async (act: () => void) => {
			act()
			await vi.waitFor(() => {
				expect(a.unsaved || b.unsaved).toBe(false)
				for (const p of [a, b]) expect([$state.snapshot(p.source.data), p.source.fields, { ...p.source.bodies }, p.source.trash]).toEqual([$state.snapshot(a.source.data), a.source.fields, { ...a.source.bodies }, a.source.trash])
			})
			await expect(Promise.resolve(store.load('app')).then(plain)).resolves.toEqual(plain({ rows: a.source.data, fields: a.source.fields, bodies: a.source.bodies, trash: a.source.trash }))
			load.mockClear()
		}
		await agree(() => a.source.write([{ row: 'r1', field: 'n', value: -1 }]))
		db.read = 0
		// (The tab that made changes of its own too: with a version, it isn't taken for the one that saved last.)
		await agree(() => b.source.write([{ row: 'r2', field: 'n', value: -2 }]))
		await agree(() => a.source.setBody('r1', page('typed')))
		await agree(() => b.source.setBody('r1', null))
		await agree(() => a.source.removeRows(['r5']))
		await agree(() => b.source.undo())
		await agree(() => b.source.restoreRows(['r5']))
		await agree(() => a.source.write([{ row: a.source.addRow(0), field: 'name', value: 'New' }]))
		await agree(() => b.source.updateField('n', { name: 'Count' }))
		expect(since).toHaveBeenCalled()
		expect(await Promise.all(since.mock.results.map((r) => r.value))).not.toContain(null)
	})
	it('knows its own saves are the last, so what one tab does asks for nothing', async () => {
		const db = table()
		const store = rowStore(db)
		await store.save('app', { v: 1, rows: rows(9), fields: FIELDS })
		const a = await visit(store)
		const [load, since] = [vi.spyOn(store, 'load'), vi.spyOn(store, 'loadSince')]
		for (const act of [() => a.source.write([{ row: 'r1', field: 'n', value: -1 }]), () => a.source.addRow(), () => a.source.removeRows(['r2']), () => a.source.updateField('n', { name: 'Count' }), () => a.source.setBody('r1', page('x'))]) {
			act()
			await a.flush()
		}
		expect([load.mock.calls.length, since.mock.calls.length]).toEqual([0, 0])
		// Someone else's save between two: only one that touches the same is asked again.
		vi.stubGlobal('BroadcastChannel', undefined)
		await store.saveChanges('app', [{ type: 'row', id: 'r3', values: { n: 30 }, unset: [] }], { at: 9, by: 'other' })
		a.source.write([{ row: 'r4', field: 'n', value: 40 }])
		await a.flush()
		expect(since).not.toHaveBeenCalled()
		a.source.write([{ row: 'r3', field: 'name', value: 'mine' }])
		await a.flush()
		await store.saveChanges('app', [{ type: 'trash', trash: [] }], { at: 10, by: 'other' })
		a.source.removeRows(['r5'])
		await a.flush()
		expect([load.mock.calls.length, since.mock.calls.length, a.source.cell('r3', 'n').value]).toEqual([0, 1, 30])
	})
	it('and a store that refuses any save not made over its last loses nothing either', async () => {
		vi.stubGlobal('BroadcastChannel', undefined)
		let kept: SavedSource & { at?: number; by?: string } = { ...first(), v: 1 } as Stored
		let n = 1
		const store: SourceStore = {
			load: async () => copy(kept),
			save: async (_, saved) => void ((kept = copy(saved as SavedSource)), n++),
			version: async () => n,
			saveChanges: async (_, changes, save) => {
				if (save!.over !== n) return null
				kept = { ...withChanges(kept, copy(changes)), at: save!.at, by: save!.by }
				return ++n
			},
		}
		const [a, b] = [await visit(store), await visit(store)]
		a.source.removeRows(['a'])
		b.source.removeRows(['b'])
		b.source.setBody('c', page('theirs'))
		await Promise.all([a.flush(), b.flush()])
		a.source.write([{ row: 'c', field: 'n', value: 7 }])
		await a.flush()
		expect(plain(kept)).toMatchObject({ rows: [{ id: 'c', values: { name: 'c', n: 7 } }], bodies: { a: page('a'), c: page('theirs') } })
		expect(kept.trash?.map((t) => t.row.id).sort()).toEqual(['a', 'b'])
	})
	it('saves all of it where another tab emptied the store', async () => {
		const store = rowStore(table())
		const [a, b] = [await visit(store, rows(3)), await visit(store, rows(3))]
		a.source.write([{ row: 'r1', field: 'n', value: -1 }])
		await saved(a)
		await vi.waitFor(() => expect(b.source.cell('r1', 'n').value).toBe(-1))
		await b.clear()
		a.source.write([{ row: 'r2', field: 'n', value: -2 }])
		await a.flush().catch(() => {})
		await a.flush()
		expect(plain(await store.load('app')).rows).toEqual(copy(a.source.data))
	})
	it('brings an older version’s data up to date once, not again with what was saved since', async () => {
		const store = rowStore(table())
		await store.save('app', { v: 1, rows: rows(3), fields: FIELDS })
		const tenfold = async () => {
			const p = persistSource(new MemorySource(structuredClone(FIELDS), [], { raw: true }), {
				key: 'app',
				version: 2,
				store,
				saveAfter: 0,
				migrate: (from) => ({ ...(from as SavedSource), rows: (from as SavedSource).rows.map((r) => ({ id: r.id, values: { ...r.values, n: Number(r.values.n) * 10 } })) }),
			})
			open.push(p)
			await p.ready
			return p
		}
		const [a, b] = [await tenfold(), await tenfold()]
		a.source.write([{ row: 'r1', field: 'n', value: 15 }])
		await a.flush()
		await vi.waitFor(() => expect(b.source.data.map((r) => r.values.n)).toEqual([0, 15, 20]))
		b.source.write([{ row: 'r2', field: 'n', value: 25 }])
		await b.flush()
		expect(((await store.load('app')) as Stored).v).toBe(2)
		expect((await tenfold()).source.data.map((r) => r.values.n)).toEqual([0, 15, 25])
	})
	it('takes in all that’s there where it can’t be told what changed', async () => {
		const store = rowStore(table())
		const [a, b] = [await visit(store, rows(3)), await visit(store, rows(3))]
		a.source.write([{ row: 'r0', field: 'n', value: -1 }])
		await saved(a)
		b.source.write([{ row: 'r1', field: 'n', value: -2 }])
		await saved(b)
		await vi.waitFor(() => expect(a.source.cell('r1', 'n').value).toBe(-2))
		vi.spyOn(store, 'loadSince').mockResolvedValue(null)
		b.source.write([{ row: 'r2', field: 'n', value: -3 }])
		await vi.waitFor(() => expect(a.source.cell('r2', 'n').value).toBe(-3))
		a.source.write([{ row: 'r0', field: 'n', value: -4 }])
		await vi.waitFor(() => expect(b.source.cell('r0', 'n').value).toBe(-4))
		// Its own save was the last one, so what it's handed has its own name on it.
		b.source.write([{ row: 'r1', field: 'n', value: -5 }])
		const theirs = b.flush()
		a.source.write([{ row: 'r2', field: 'n', value: -6 }])
		await Promise.all([theirs, a.flush()])
		await vi.waitFor(() => expect([a, b].map((p) => p.source.data.map((r) => r.values.n))).toEqual([[-4, -5, -6], [-4, -5, -6]]))
	})
})

/** A file with a number beside it that goes up at every save: what a server or `update … where version = ?` does. */
const oneValue = (wait: () => Promise<void> = async () => {}) => {
	const db = { json: null as string | null, n: 0 }
	const store = {
		load: vi.fn(async () => (await wait(), db.json === null ? null : JSON.parse(db.json))),
		save: vi.fn(async (_: string, saved: unknown) => {
			await wait()
			db.json = JSON.stringify(saved)
			db.n++
		}),
		version: vi.fn(async () => (await wait(), db.json === null ? null : db.n)),
		saveOver: vi.fn(async (_: string, saved: unknown, version: string | number | null) => {
			await wait()
			if ((db.json === null ? null : db.n) !== version) return null
			db.json = JSON.stringify(saved)
			await Promise.resolve()
			return ++db.n
		}),
	} satisfies SourceStore
	return { db, store }
}

describe('a store with `saveOver`', () => {
	it('is asked for everything once, not before each save', async () => {
		const { db, store } = oneValue()
		const p = await visit(store, rows(3))
		for (let n = 0; n < 4; n++) {
			p.source.write([{ row: 'r1', field: 'n', value: 10 + n }])
			await p.flush()
		}
		expect([store.load, store.version, store.saveOver, store.save].map((f) => f.mock.calls.length)).toEqual([1, 1, 4, 0])
		expect((JSON.parse(db.json!) as Stored).rows[1].values.n).toBe(13)
	})
	it('is asked again when another device saved since, and what both changed is kept', async () => {
		vi.stubGlobal('BroadcastChannel', undefined)
		const { db, store } = oneValue()
		const [a, b] = [await visit(store, rows(3)), await visit(store, rows(3))]
		a.source.write([{ row: 'r0', field: 'n', value: -1 }])
		await a.flush()
		// (The first save of the other one: nothing was there when it opened.)
		b.source.write([{ row: 'r1', field: 'n', value: -2 }])
		await b.flush()
		expect((JSON.parse(db.json!) as Stored).rows.map((r) => r.values.n)).toEqual([-1, -2, 2])
		a.source.write([{ row: 'r2', field: 'n', value: -3 }])
		await a.flush()
		expect((JSON.parse(db.json!) as Stored).rows.map((r) => r.values.n)).toEqual([-1, -2, -3])
		expect(a.source.data.map((r) => r.values.n)).toEqual([-1, -2, -3])
	})
	it('leaves a newer value alone after a save that was refused', async () => {
		vi.stubGlobal('BroadcastChannel', undefined)
		const { db, store } = oneValue()
		const [a, b] = [await visit(store, rows(3)), await visit(store, rows(3))]
		a.source.write([{ row: 'r0', field: 'n', value: 5 }])
		await a.flush()
		b.source.write([{ row: 'r1', field: 'n', value: -2 }])
		await b.flush()
		b.source.write([{ row: 'r0', field: 'n', value: 7 }])
		await b.flush()
		a.source.write([{ row: 'r2', field: 'n', value: 1 }])
		await a.flush()
		expect((JSON.parse(db.json!) as Stored).rows.map((r) => r.values.n)).toEqual([7, -2, 1])
	})
	it('says so where the store forgets to answer', async () => {
		const { store } = oneValue()
		const p = await visit({ ...store, saveOver: (async () => {}) as never }, rows(1))
		p.source.write([{ row: 'r0', field: 'n', value: 5 }])
		await expect(p.flush()).rejects.toThrow('saveOver')
		expect(p.unsaved).toBe(true)
	})
	it('a tab told what another saved goes on without asking', async () => {
		const { store } = oneValue()
		const [a, b] = [await visit(store, rows(3)), await visit(store, rows(3))]
		a.source.write([{ row: 'r0', field: 'n', value: -1 }])
		await saved(a)
		await vi.waitFor(() => expect(b.source.cell('r0', 'n').value).toBe(-1))
		store.load.mockClear()
		for (let n = 1; n < 4; n++) {
			a.source.write([{ row: 'r1', field: 'n', value: n * 10 }])
			await vi.waitFor(() => expect(b.source.cell('r1', 'n').value).toBe(n * 10))
			b.source.write([{ row: 'r2', field: 'n', value: n * 10 }])
			await vi.waitFor(() => expect(a.source.cell('r2', 'n').value).toBe(n * 10))
		}
		expect(store.load).not.toHaveBeenCalled()
	})
})

describe('devices that save at the same moment', () => {
	for (const kind of ['one value', 'rows'] as const)
		for (const told of [false, true])
			it(`lose nothing: ${kind}${told ? ', in tabs that tell each other' : ''}`, async () => {
				vi.useFakeTimers()
				if (!told) vi.stubGlobal('BroadcastChannel', undefined)
				for (let seed = 1; seed <= RUNS; seed++) {
					const r = random(seed)
					let calm = false
					const wait = async () => {
						if (calm) return
						await new Promise((done) => setTimeout(done, r(400)))
						if (!r(9)) throw new Error('no')
					}
					const db = table(wait)
					const store = kind === 'rows' ? rowStore(db) : oneValue(wait).store
					calm = true
					const block = (who: number, text: string) => ({ type: 'paragraph', attrs: { id: `b${who}` }, content: [{ type: 'text', text }] })
					await store.save('app', { v: 1, rows: [...rows(9), { id: 'all', values: {} }], fields: FIELDS, bodies: { all: { type: 'doc', content: [0, 1, 2].map((who) => block(who, 'first')) } } })
					const people = await Promise.all([0, 1, 2].map(() => visit(store, [], 100)))
					calm = false
					// Each writes in rows and pages of their own and in a paragraph of one that's everyone's, and adds and deletes rows and properties.
					const last = new Map<string, unknown>()
					for (let i = 0; i < 40; i++) {
						const who = r(3)
						const s = people[who].source
						const row = `r${who + 3 * r(3)}`
						const what = r(10)
						if (what < 3 && s.rows.includes(row)) {
							s.write([{ row, field: 'n', value: i }])
							last.set(`${row} n`, i)
						} else if (what === 3) {
							s.setBody(row, page(`text ${i}`))
							if (s.rows.includes(row)) last.set(`${row} page`, `text ${i}`)
						} else if (what === 4) {
							const id = s.addRow(r(5))
							s.write([{ row: id, field: 'name', value: `new ${i}` }])
							last.set(`${id} name`, `new ${i}`)
						} else if (what === 5 && i > 30 && s.rows.includes(row)) {
							s.removeRows([row])
							for (const k of ['n', 'page']) last.delete(`${row} ${k}`)
							last.set(`${row} gone`, true)
						} else if (what === 6) {
							const doc = copy(s.body('all')) as { content: unknown[] }
							doc.content[doc.content.findIndex((b) => (b as { attrs: { id: string } }).attrs.id === `b${who}`)] = block(who, `part ${i}`)
							s.setBody('all', doc)
							last.set(`all page${who}`, `part ${i}`)
						} else if (what === 7) last.set(`${s.addField('text', `Property ${i}`)} property`, true)
						else await vi.advanceTimersByTimeAsync(r(700))
					}
					calm = true
					await vi.advanceTimersByTimeAsync(120_000)
					for (const p of people) await p.flush()
					await vi.advanceTimersByTimeAsync(1000)
					const end = (await store.load('app')) as Stored
					for (const [k, v] of last) {
						const [id, what] = k.split(' ')
						const row = end.rows.find((o) => o.id === id)
						// (An earlier text of the same person may stand beside the last one, where a save of theirs failed.)
						if (what === 'property') expect(end.fields?.map((f) => f.id), `seed ${seed}: ${k}`).toContain(id)
						else if (what.startsWith('page')) expect(JSON.stringify(end.bodies?.[id]), `seed ${seed}: ${k}`).toContain(`"${v}"`)
						else expect(what === 'gone' ? !row && end.trash?.some((t) => t.row.id === id) : row?.values[what], `seed ${seed}: ${k}`).toEqual(v)
					}
					expect(end.rows.map((o) => o.id).sort()).toEqual([...new Set(end.rows.map((o) => o.id))].sort())
					for (const p of open.splice(0)) p.stop()
					localStorage.clear()
				}
			}, 600_000)
})
