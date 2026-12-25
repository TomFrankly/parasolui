// Pages read as they're opened (`SourceStore.loadBody`): one that wasn't read isn't known, which is neither empty nor deleted, so whatever is
// done to its row, by this tab, another or a closed one, and whatever fails meanwhile, what the store has of it stays. Last, the
// same random people over a store that hands over every page as it opens and one that doesn't: the same is kept and shown.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataSource, Field } from '../core/model'
import { MemorySource, type MemoryRow } from './memory.svelte'
import { persistSource, type PersistedSource, type PersistOptions, type SourceStore } from './persist.svelte'
import { rowStore, type RowStore } from './row-store'
import type { SavedSource } from './saved-source'

const env = (name: string, or: number) => Number((globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env[name] ?? or)
/** `RUNS=1000 SEED=5` looks further. */
const [RUNS, SEED] = [env('RUNS', 12), env('SEED', 1)]
const random = (seed: number) => () => {
	seed = (seed + 0x6d2b79f5) | 0
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const plain = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)))
const doc = (...texts: string[]) => ({ type: 'doc', content: texts.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })) })
const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
]
const IDS = ['a', 'b', 'c', 'd']
const rows = (): MemoryRow[] => IDS.map((id, n) => ({ id, values: { name: id.toUpperCase(), n } }))
const pages = (): Record<string, unknown> => ({ ...Object.fromEntries(IDS.slice(0, 3).map((id) => [id, doc(`${id} one`, `${id} two`)])), t: doc('t one') })
/** Four rows, the last without a page, and one in the trash with one. */
const first = () => ({ v: 1, rows: rows(), fields: FIELDS, bodies: pages(), trash: [{ row: { id: 't', values: { name: 'T' } }, at: 0, deleted: 5 }], at: 1, by: 'x' })

/** One database that any number of tabs open, each with a store of its own. `reading`: runs before each page is read; `saving`, before what's written is kept. */
const database = () => {
	const db = {
		all: new Map<string, string>(),
		read: [] as string[],
		reading: (async () => {}) as (row: string) => Promise<unknown>,
		saving: () => {},
		page: (row: string) => JSON.parse(db.all.get(`k/page/${row}`) ?? 'null') as unknown,
		/** What's kept, but for the log. */
		get kept() {
			return Object.fromEntries([...db.all].filter(([k]) => !/^k\/(about|log)/.test(k)).sort(([a], [b]) => (a < b ? -1 : 1)))
		},
		store: (options: { every?: boolean; since?: boolean } = {}): RowStore => {
			const { every = false, since = true } = options
			const store = rowStore({
				pagesWhenOpened: !every,
				transact: (work) => {
					const now = last.then(async () => {
						const next = new Map(db.all)
						let wrote = false
						const out = await work({
							get: (k) => JSON.parse(next.get(k) ?? 'null'),
							list: (p) => [...next].filter(([k]) => k.startsWith(p)).map(([k, v]) => [k, JSON.parse(v)] as const),
							put: (k, v) => ((wrote = true), next.set(k, JSON.stringify(v))),
							delete: (k) => ((wrote = true), next.delete(k)),
						})
						if (wrote) db.saving()
						db.all = next
						return out
					})
					last = now.catch(() => {})
					return now
				},
			})
			const { loadBody } = store
			if (loadBody)
				store.loadBody = async (key, row) => {
					db.read.push(row)
					const page = await loadBody(key, row)
					await db.reading(row)
					return page
				}
			return since ? store : { ...store, loadSince: async () => null }
		},
	}
	let last: Promise<unknown> = Promise.resolve()
	return db
}
const open: { stop(): void }[] = []
const visit = async (store: SourceStore, options: Partial<PersistOptions> = {}, seed: MemoryRow[] = []) => {
	const p = persistSource(new MemorySource(structuredClone(FIELDS), seed, { raw: true }), { key: 'k', store, saveAfter: 0, ...options })
	open.push(p)
	await p.ready
	return { ...p, source: p.source as MemorySource & Required<Pick<DataSource, 'loadBody' | 'bodyLoaded' | 'bodyError'>>, p }
}
const quiet = async (...tabs: { p: PersistedSource<MemorySource> }[]) => {
	for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 5))
	await vi.waitFor(() => expect(tabs.some((t) => t.p.unsaved)).toBe(false), 10_000)
}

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

describe('a page that isn’t read', () => {
	it('is read when it’s asked for, once, and wakes what draws it and nothing else', async () => {
		const db = database()
		await db.store().save('k', first())
		const { source } = await visit(db.store())
		expect([db.read, source.bodies, source.trash.length]).toEqual([[], {}, 1])
		const drawn: Record<string, unknown[]> = { a: [], b: [], d: [] }
		const stop = $effect.root(() => {
			for (const id of Object.keys(drawn)) $effect(() => void drawn[id].push(source.bodyLoaded(id) ? plain(source.body(id)) : 'reading'))
		})
		await Promise.all([source.loadBody('a'), source.loadBody('a')])
		await vi.waitFor(() => expect(drawn).toEqual({ a: ['reading', doc('a one', 'a two')], b: ['reading', doc('b one', 'b two')], d: ['reading', null] }))
		await source.loadBody('b')
		expect(db.read.sort()).toEqual(['a', 'b', 'd'])
		stop()
	})
	it('stays in the store whatever is done to its row', async () => {
		const db = database()
		await db.store().save('k', first())
		const one = await visit(db.store())
		const { source } = one
		const all = plain(pages())
		const step = async (act: () => void) => {
			act()
			await one.flush()
			await quiet(one)
			expect(Object.fromEntries([...db.all].filter(([k]) => k.startsWith('k/page/')).map(([k, v]) => [k.slice(7), JSON.parse(v)]))).toEqual(all)
		}
		await step(() => source.write([{ row: 'a', field: 'n', value: 9 }]))
		await step(() => source.moveRows(['b'], 0))
		await step(() => source.removeRows(['a', 'c']))
		await step(() => source.undo())
		await step(() => source.redo())
		await step(() => source.restoreRows(['c']))
		await step(() => source.undo())
		await step(() => source.restoreRows(['t', 'a']))
		await step(() => source.updateField('n', { name: 'Count' }))
		await step(() => one.save())
		// Really deleted: then it goes, its page unread or not.
		source.purgeRows(['c'])
		await one.flush()
		expect([db.page('c'), db.page('a'), db.page('t')]).toEqual([null, all.a, all.t])
	})
	it('that was read, or written without that, is kept as any other', async () => {
		const db = database()
		await db.store().save('k', first())
		const one = await visit(db.store())
		await one.source.loadBody('a')
		one.source.setBody('a', doc('a one', 'typed'))
		one.source.setBody('b', doc('all new'))
		one.source.setBody('c', null)
		expect(['a', 'b', 'c'].map((id) => one.source.bodyLoaded(id))).toEqual([true, true, true])
		await one.flush()
		expect([db.page('a'), db.page('b'), db.page('c')]).toEqual([doc('a one', 'typed'), doc('all new'), null])
		// Taken back to what it was: that's told too.
		one.source.setBody('b', null)
		await one.flush()
		expect([db.page('b'), db.read]).toEqual([null, ['a']])
	})
	it('that can’t be read says so, stays, and is asked for again by `loadBody`', async () => {
		const db = database()
		await db.store().save('k', first())
		const one = await visit(db.store())
		db.reading = () => Promise.reject(new Error('disk'))
		await expect(one.source.loadBody('a')).rejects.toThrow('disk')
		expect([one.source.bodyLoaded('a'), one.source.bodyError('a'), one.source.body('a'), one.source.bodyError('b')]).toEqual([false, 'disk', null, null])
		one.source.write([{ row: 'a', field: 'n', value: 9 }])
		one.save()
		await one.flush()
		expect([db.page('a'), one.p.error]).toEqual([doc('a one', 'a two'), null])
		db.reading = async () => {}
		await one.source.loadBody('a')
		expect([one.source.bodyLoaded('a'), one.source.bodyError('a'), one.source.body('a')]).toEqual([true, null, doc('a one', 'a two')])
	})
	it('written while it’s being read, or changed by another tab meanwhile, isn’t put back as it was', async () => {
		for (const since of [true, false]) {
			const db = database()
			await db.store().save('k', first())
			const [one, other] = [await visit(db.store({ since })), await visit(db.store({ since }))]
			// (Read there first, as an editor does: one typed over unread, and then found saved by another tab, keeps both texts.)
			await other.source.loadBody('b')
			db.read = []
			let answer = () => {}
			const held = new Promise<void>((r) => (answer = r))
			// (Only the first reads wait: they have the page as it was by then.)
			db.reading = (row) => (db.read.filter((r) => r === row).length === 1 ? held : Promise.resolve())
			const read = Promise.all([one.source.loadBody('a'), one.source.loadBody('b')])
			await vi.waitFor(() => expect(db.read).toEqual(['a', 'b']))
			one.source.setBody('a', doc('typed here'))
			await quiet(one)
			other.source.setBody('b', doc('typed there'))
			await quiet(other)
			if (since) await vi.waitFor(() => expect(one.source.body('b')).toEqual(doc('typed there')))
			answer()
			await read
			await vi.waitFor(() => expect([one.source.body('a'), one.source.body('b')]).toEqual([doc('typed here'), doc('typed there')]))
			one.source.setBody('b', doc('typed there', 'and here'))
			await quiet(one, other)
			expect([db.page('a'), db.page('b')]).toEqual([doc('typed here'), doc('typed there', 'and here')])
			for (const p of open.splice(0)) p.stop()
		}
	})
	it('and one on screen follow what another tab does, told of it or not', async () => {
		for (const since of [true, false]) {
			const db = database()
			await db.store().save('k', first())
			const [one, other] = [await visit(db.store({ since })), await visit(db.store({ since }))]
			await one.source.loadBody('a')
			await Promise.all(['a', 'b', 'c'].map((id) => other.source.loadBody(id)))
			const seen: boolean[] = []
			const stop = $effect.root(() => {
				$effect(() => void seen.push(one.source.bodyLoaded('a')))
			})
			other.source.setBody('b', doc('b one', 'typed'))
			other.source.removeRows(['c'])
			await quiet(other, one)
			await vi.waitFor(() => expect(one.source.rows).toEqual(['a', 'b', 'd']))
			other.source.setBody('a', doc('a one', 'typed'))
			await quiet(other, one)
			await vi.waitFor(() => expect(one.source.body('a')).toEqual(doc('a one', 'typed')))
			await one.source.loadBody('b')
			expect(one.source.body('b')).toEqual(doc('b one', 'typed'))
			// (An editor that's open isn't taken off the screen for it, nor one that was written in and not read.)
			one.source.setBody('d', doc('new'))
			await quiet(one, other)
			other.source.write([{ row: 'a', field: 'n', value: 7 }])
			await quiet(other, one)
			await vi.waitFor(() => expect(one.source.cell('a', 'n').value).toBe(7))
			expect(one.source.bodies.d).toEqual(doc('new'))
			expect(seen).not.toContain(false)
			one.source.restoreRows(['c'])
			await quiet(other, one)
			expect([db.page('c'), db.page('t')]).toEqual([doc('c one', 'c two'), doc('t one')])
			stop()
			for (const p of open.splice(0)) p.stop()
		}
	})
	it('that fails to come halfway through another tab’s version keeps all of that out, and the store as it is', async () => {
		const db = database()
		await db.store().save('k', first())
		const [one, other] = [await visit(db.store({ since: false })), await visit(db.store({ since: false }))]
		await Promise.all(['a', 'b'].map((id) => one.source.loadBody(id)))
		db.reading = (row) => (row === 'b' ? Promise.reject(new Error('disk')) : Promise.resolve())
		other.source.write([{ row: 'c', field: 'n', value: 7 }])
		await quiet(other)
		expect([one.source.cell('c', 'n').value, one.source.body('a'), one.source.body('b')]).toEqual([2, doc('a one', 'a two'), doc('b one', 'b two')])
		one.source.write([{ row: 'a', field: 'n', value: 8 }])
		await one.flush()
		expect(db.page('b')).toEqual(doc('b one', 'b two'))
		db.reading = async () => {}
		other.source.write([{ row: 'd', field: 'n', value: 6 }])
		await vi.waitFor(() => expect(one.source.data.map((r) => r.values.n)).toEqual([8, 1, 7, 6]))
	})
	it('that a closed tab left something of is read again with a version from another tab, until it’s saved', async () => {
		const db = database()
		await db.store().save('k', first())
		const closed = await visit(db.store())
		await closed.source.loadBody('a')
		const refuse = () => {
			throw new Error('off')
		}
		db.saving = refuse
		closed.source.setBody('a', doc('a one', 'left'))
		window.dispatchEvent(new Event('pagehide'))
		closed.stop()
		await new Promise((r) => setTimeout(r, 5))
		const one = await visit(db.store({ since: false }))
		await new Promise((r) => setTimeout(r, 20))
		expect([one.p.unsaved, one.source.bodies.a]).toEqual([true, doc('a one', 'left')])
		db.saving = () => {}
		const other = await visit(db.store({ since: false }))
		// Neither wrote in the block the other did. (What was left is the other's too by now, so it's saved by then.)
		other.source.setBody('a', doc('changed', 'left'))
		other.source.setBody('b', doc('written blind'))
		await quiet(other, one)
		await vi.waitFor(() => expect(one.source.bodies.a).toEqual(doc('changed', 'left')), 10_000)
		expect([db.page('a'), one.copies.list]).toEqual([doc('changed', 'left'), []])
	}, 30_000)
	it('is read before what a closed tab left goes over it; where it can’t be, nothing is saved', async () => {
		const db = database()
		await db.store().save('k', first())
		const closed = await visit(db.store())
		await closed.source.loadBody('a')
		db.saving = () => {
			throw new Error('off')
		}
		closed.source.setBody('a', doc('a one', 'left'))
		closed.source.write([{ row: 'b', field: 'n', value: 5 }])
		closed.source.removeRows(['c'])
		window.dispatchEvent(new Event('pagehide'))
		closed.stop()
		await new Promise((r) => setTimeout(r, 5))
		expect(Object.keys(localStorage)).toHaveLength(1)
		db.saving = () => {}
		// Someone else typed in the other block of that page since.
		await db.store().saveChanges('k', [{ type: 'row', id: 'a', values: {}, unset: [], body: doc('changed', 'a two') }], { at: 2, by: 'y' })
		db.reading = () => Promise.reject(new Error('disk'))
		db.read = []
		const blind = await visit(db.store())
		expect([db.read, blind.unreadable]).toEqual([['a'], 'store'])
		blind.source.write([{ row: blind.source.addRow(), field: 'name', value: 'x' }])
		blind.stop()
		db.reading = async () => {}
		const next = await visit(db.store())
		await next.flush()
		expect([db.page('a'), db.page('b'), db.page('c'), next.source.rows, next.source.trash.map((t) => t.row.id)]).toEqual([doc('a one', 'left'), doc('b one', 'b two'), doc('c one', 'c two'), ['a', 'b', 'd'], ['c', 't']])
		expect(next.copies.list.map((c) => [c.of, c.why, (c.value as { body: unknown }).body])).toEqual([['a', 'changed', doc('changed', 'a two')]])
	})
	it('goes through `migrate` with the rest, once', async () => {
		const db = database()
		await db.store().save('k', first())
		const loud = (saved: unknown) => {
			const s = saved as SavedSource
			return { ...s, bodies: Object.fromEntries(Object.entries(s.bodies ?? {}).map(([id, d]) => [id, JSON.parse(JSON.stringify(d).toUpperCase().replaceAll('"TYPE":"DOC"', '"type":"doc"'))])) }
		}
		const migrate = vi.fn(loud)
		const one = await visit(db.store(), { version: 2, migrate })
		expect(db.read.sort()).toEqual(['a', 'b', 'c', 'd', 't'])
		one.source.write([{ row: 'a', field: 'n', value: 9 }])
		await one.flush()
		db.read = []
		const two = await visit(db.store(), { version: 2, migrate })
		expect([migrate.mock.calls.length, db.read]).toEqual([1, []])
		await two.source.loadBody('t')
		expect(two.source.body('t')).toEqual(loud({ rows: [], bodies: { t: doc('t one') } }).bodies.t)
	})
	it('goes back to the trash with its row where a restore is undone, whatever came in since', async () => {
		for (const since of [true, false]) {
			const db = database()
			await db.store().save('k', first())
			const [one, other] = [await visit(db.store({ since })), await visit(db.store({ since }))]
			one.source.restoreRows(['t'])
			await quiet(one, other)
			await one.source.loadBody('b')
			other.source.setBody('b', doc('typed there'))
			await quiet(other)
			await vi.waitFor(() => expect(one.source.body('b')).toEqual(doc('typed there')))
			db.read = []
			one.source.undo()
			await quiet(one, other)
			expect([one.source.rows, one.source.trash.map((t) => t.row), db.page('t')]).toEqual([IDS, [{ id: 't', values: { name: 'T' } }], doc('t one')])
			one.source.redo()
			await quiet(one, other)
			expect([one.source.rows.includes('t'), one.source.trash, db.page('t'), db.read.includes('t')]).toEqual([true, [], doc('t one'), false])
			for (const p of open.splice(0)) p.stop()
		}
	})
	it('isn’t set aside as another version where two tabs restore its row at once', async () => {
		const db = database()
		await db.store().save('k', first())
		const [one, other] = [await visit(db.store(), { saveAfter: 60 }), await visit(db.store())]
		await other.source.loadBody('t')
		let answer = () => {}
		db.reading = () => new Promise<void>((r) => (answer = r))
		other.source.restoreRows(['t'])
		one.source.restoreRows(['t'])
		await new Promise((r) => setTimeout(r, 40))
		await quiet(one, other)
		await vi.waitFor(() => expect([one, other].map((t) => t.source.rows.includes('t'))).toEqual([true, true]))
		answer()
		await one.source.loadBody('t')
		expect([one.copies.list, other.copies.list, one.source.body('t'), db.page('t')]).toEqual([[], [], doc('t one'), doc('t one')])
	})
	it('read while a save is on its way isn’t taken for a change made here', async () => {
		const db = database()
		await db.store().save('k', first())
		const store = db.store()
		const { saveChanges } = store
		let answer = () => {}
		const held = new Promise<void>((r) => (answer = r))
		let off = false
		store.saveChanges = async (...a) => {
			if (off) throw new Error('off')
			await saveChanges(...a)
			await held
		}
		const [one, other] = [await visit(store), await visit(db.store())]
		one.source.write([{ row: 'a', field: 'n', value: 9 }])
		// (Every row gone through, as before closing.)
		const flushed = one.flush()
		await vi.waitFor(() => expect(JSON.parse(db.all.get('k/row/a')!).n).toBe(9))
		await one.source.loadBody('b')
		answer()
		await flushed
		await vi.waitFor(() => expect(other.source.cell('a', 'n').value).toBe(9))
		// (Something not saved yet: the two are merged.)
		off = true
		one.source.write([{ row: 'c', field: 'n', value: 8 }])
		await new Promise((r) => setTimeout(r, 20))
		other.source.setBody('b', doc('typed there'))
		await quiet(other)
		await vi.waitFor(() => expect(one.source.body('b')).toEqual(doc('typed there')))
		off = false
		await one.flush()
		expect([one.copies.list, one.source.body('b'), db.page('b')]).toEqual([[], doc('typed there'), doc('typed there')])
	})
	it('that another tab saved into an empty store first stays there', async () => {
		// (No word from the other: the store is looked at again before all of it is saved.)
		vi.stubGlobal('BroadcastChannel', undefined)
		for (const over of [true, false]) {
			const db = database()
			const make = () => (over ? db.store() : { ...db.store(), saveOver: undefined })
			const [one, other] = [await visit(make(), {}, rows()), await visit(make(), {}, rows())]
			other.source.setBody('a', doc('typed there'))
			await other.flush()
			one.source.setBody('b', doc('typed here'))
			await one.flush()
			expect([db.page('a'), db.page('b')]).toEqual([doc('typed there'), doc('typed here')])
			await one.source.loadBody('a')
			expect(one.source.body('a')).toEqual(doc('typed there'))
			for (const p of open.splice(0)) p.stop()
		}
	})
	it('is never put in the store as anything, where someone emptied it or it’s forgotten here', async () => {
		const db = database()
		await db.store().save('k', first())
		const [one, other] = [await visit(db.store()), await visit(db.store())]
		await one.source.loadBody('a')
		await other.clear()
		one.source.write([{ row: 'a', field: 'n', value: 9 }])
		await one.flush().catch(() => {})
		await one.flush()
		expect(Object.keys(db.kept).filter((k) => k.startsWith('k/page/'))).toEqual(['k/page/a'])
		await one.source.loadBody('b')
		expect([one.source.bodyLoaded('b'), one.source.body('b')]).toEqual([true, null])
	})
	it('needs a store that can say what changed and which version it has', async () => {
		const { loadBody, load, save, saveChanges, version } = database().store()
		const make = (store: SourceStore, only?: PersistOptions['only']) => () => persistSource(new MemorySource(FIELDS, []), { key: 'k', store, only }).stop()
		expect(make({ load, save, loadBody })).toThrow('needs saveChanges and version')
		expect(make({ load, save, saveChanges, loadBody })).toThrow('needs saveChanges and version')
		expect(make({ load, save, saveChanges, version, loadBody }, ['n'])).toThrow('only')
		expect(make({ load, save, saveChanges, version, loadBody }, 'settings')).not.toThrow()
	})
})

/** Tabs in one browser: what one says, the others hear a tick later. */
class Channel {
	static all = new Set<Channel>()
	onmessage: ((e: { data: unknown }) => void) | null = null
	constructor(public name: string) {
		Channel.all.add(this)
	}
	postMessage(data: unknown) {
		for (const c of Channel.all) if (c !== this && c.name === this.name) void Promise.resolve().then(() => Channel.all.has(c) && c.onmessage?.({ data: structuredClone(data) }))
	}
	close() {
		Channel.all.delete(this)
	}
}

describe('pages read as they’re opened', () => {
	/** Two tabs doing `seed`'s steps, each settled before the next. What's kept, shown and set aside after each. */
	const run = async (seed: number, every: boolean, since: boolean) => {
		const r = random(seed)
		const pick = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)]
		localStorage.clear()
		Channel.all.clear()
		// (A day after the run before: a change is always later than the last one, and the trash is in the order of its times. Clearing the timers sets the clock back.)
		const next = Math.max(Date.UTC(2030, 0, 1), Date.now() + 86_400_000)
		vi.clearAllTimers()
		vi.setSystemTime(next)
		const db = database()
		await db.store().save('k', first())
		db.reading = () => new Promise((d) => setTimeout(d, 3))
		const settle = (ms = 20_000) => vi.advanceTimersByTimeAsync(ms)
		const enter = async () => {
			const at = visit(db.store({ every, since }))
			await settle()
			return at
		}
		const tabs = [await enter(), await enter()]
		/** Opens a page: the same wait for both. */
		const read = async (tab: (typeof tabs)[number], id: string) => {
			void tab.source.loadBody?.(id).catch(() => {})
			await settle(10)
		}
		/** Without what counts on from the run before: a new row's id (here its place among the new ones), and the exact time of a change. */
		const added: string[] = []
		const place = (id: string) => (added.includes(id) || added.push(id), `row ${added.indexOf(id)}`)
		const ids = (s: string) => s.replace(/row-[a-z0-9]+-[a-z0-9]+/g, place).replace(/\d{13}/g, 'then')
		const out: string[] = []
		const deleted = new Set<string>()
		for (let n = 0; n < 25; n++) {
			const i = Math.floor(r() * 2)
			let { source } = tabs[i]
			const row = pick(source.rows) ?? 'none'
			for (const t of tabs) for (const x of t.source.trash) deleted.add(x.row.id)
			const act = pick(['value', 'value', 'type', 'type', 'type', 'over', 'empty', 'remove', 'remove', 'undo', 'redo', 'restore', 'restore', 'purge', 'add', 'move', 'drop', 'leave', 'leave', 'refused'])
			const type = async (id: string) => {
				await read(tabs[i], id)
				const page = plain(source.body(id) ?? doc('new')) as ReturnType<typeof doc>
				page.content[Math.floor(r() * page.content.length)] = doc(`typed ${n}`).content[0]
				source.setBody(id, page)
			}
			if (act === 'value') source.write([{ row, field: 'n', value: 100 + n }])
			else if (act === 'type') await type(row)
			else if (act === 'over') source.setBody(row, doc(`over ${n}`))
			else if (act === 'empty') source.setBody(row, null)
			else if (act === 'remove') source.removeRows([row])
			else if (act === 'undo') {
				// (Undoing a restore after another tab's save goes by whether the row has a page here.)
				if (!source.past.at(-1)?.label.startsWith('Restore')) source.undo()
			}
			else if (act === 'redo') source.redo()
			else if (act === 'restore') source.restoreRows(source.trash.slice(0, 1).map((t) => t.row.id))
			else if (act === 'purge') source.purgeRows(source.trash.slice(-1).map((t) => t.row.id))
			else if (act === 'add') source.setBody(source.addRow(), doc(`added ${n}`))
			else if (act === 'move') source.moveRows([row], Math.floor(r() * source.rows.length))
			else if (act === 'drop' && !deleted.has(row)) source.drop([row])
			else if (act === 'refused') {
				db.saving = () => {
					throw new Error('no')
				}
				source.write([{ row, field: 'n', value: 100 + n }])
				source.restoreRows(source.trash.slice(0, 1).map((t) => t.row.id))
				await settle(700)
				db.saving = () => {}
			} else if (act === 'leave') {
				// Closed before any of it is saved.
				db.saving = () => {
					throw new Error('no')
				}
				if (r() < 0.7) await type(row)
				source.write([{ row: pick(source.rows) ?? 'none', field: 'name', value: `left ${n}` }])
				if (r() < 0.4) source.removeRows([pick(source.rows) ?? 'none'])
				if (r() < 0.4) source.restoreRows(source.trash.slice(0, 1).map((t) => t.row.id))
				window.dispatchEvent(new Event('pagehide'))
				tabs[i].stop()
				await settle(100)
				db.saving = () => {}
				tabs[i] = await enter()
				source = tabs[i].source
			}
			await settle()
			const shown = tabs.map((t) => [t.source.data, t.source.fields, t.source.trash, t.p.unsaved, String(t.p.error), t.copies.list.map((c) => JSON.stringify([c.of, c.why, c.value])).sort()])
			out.push(ids(JSON.stringify([n, act, db.kept, shown], null, 1)))
		}
		for (const t of tabs) {
			const { source } = t
			const all: Record<string, unknown> = {}
			for (const id of [...source.rows, ...source.trash.map((x) => x.row.id)]) {
				await read(t, id)
				all[id] = source.body(id)
			}
			out.push(ids(JSON.stringify(all, null, 1)))
		}
		for (const p of open.splice(0)) p.stop()
		return out
	}
	it('keep and show the same as pages read at the start, whatever two tabs do', async () => {
		vi.useFakeTimers()
		vi.stubGlobal('BroadcastChannel', Channel)
		for (let seed = SEED; seed < SEED + RUNS; seed++) {
			const since = seed % 2 === 0
			const [all, opened] = [await run(seed, true, since), await run(seed, false, since)]
			for (const [i, was] of all.entries()) expect(opened[i], `seed ${seed}, ${since ? 'told what changed' : 'all of it loaded again'}, after ${all.slice(0, i + 1).map((s) => s.split('\n')[2]?.trim())}`).toBe(was)
		}
	}, 600_000)
})
