// A query source fed by a sync engine: pending writes shown through
// `overlay` and never written into the row cache, and the authority's changes taken in through
// `applyChanges`, which patches held rows in place and asks the view again only when a change
// could move its rows (a delete, a row it doesn't hold, a field it filters, sorts or searches by).
import { describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import { QuerySource, type QueryTransport } from './query.svelte'
import { MemorySource } from './memory.svelte'
import { answerFromSource, type Field, type PageQuery, type QueryRequest, type Value } from '../core'

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
]
const tick = () => new Promise((r) => setTimeout(r, 0))
const Q = (q: Partial<PageQuery> = {}): PageQuery => ({ sorts: [], filters: [], match: 'all', search: '', ...q })

function setup() {
	const src = new MemorySource(structuredClone(FIELDS), Array.from({ length: 300 }, (_, i) => ({ id: `r${i}`, values: { name: `row ${i}`, n: i } })), { raw: true })
	const asked: QueryRequest[] = []
	const writes: unknown[] = []
	// The pending layer, as an app's sync engine keeps it: row → values over the synced ones.
	let pending = $state<Record<string, Record<string, Value>>>({})
	const t: QueryTransport = {
		query: async (req) => (asked.push(req), answerFromSource(src, req)),
		write: async (req) => {
			writes.push(req)
			for (const e of req.edits) pending = { ...pending, [e.row]: { ...pending[e.row], [e.field]: e.value ?? null } }
			return { rows: [], labels: {} }
		},
	}
	const s = new QuerySource('x', FIELDS, t, { pageSize: 50, prefetch: 0, overlay: (row, v) => (v && pending[row] ? { ...v, ...pending[row] } : v) })
	return { s, src, asked, writes, setPending: (p: typeof pending) => (pending = p) }
}

describe('QuerySource with a sync overlay', () => {
	it('shows a write through the overlay and never writes it into the row cache', async () => {
		const { s, writes, setPending } = setup()
		s.want(0, 40)
		await tick()
		s.write([{ row: 'r3', field: 'n', value: 99 }])
		await tick()
		expect(writes).toHaveLength(1)
		expect(s.cell('r3', 'n').value).toBe(99)
		// The pending write is dropped (refused): the synced value shows again, with nothing to put back.
		setPending({})
		expect(s.cell('r3', 'n').value).toBe(3)
	})

	it('undo is a new write of the values shown before', async () => {
		const { s, writes } = setup()
		s.want(0, 40)
		await tick()
		s.write([{ row: 'r1', field: 'name', value: 'one' }])
		await tick()
		s.undo()
		await tick()
		expect(writes).toHaveLength(2)
		expect((writes[1] as { edits: unknown[] }).edits).toEqual([{ row: 'r1', field: 'name', value: 'row 1' }])
		expect(s.cell('r1', 'name').value).toBe('row 1')
	})

	it('patches a held row in place when the change cannot move it', async () => {
		const { s, asked } = setup()
		s.want(0, 40)
		await tick()
		const n = asked.length
		expect(s.applyChanges([{ row: 'r2', op: 'put', fields: { name: 'two' } }])).toBe(false)
		expect(s.cell('r2', 'name').value).toBe('two')
		await tick()
		expect(asked.length).toBe(n)
	})

	it('asks the view again, keeping its rows, when a change could move them', async () => {
		const { s, src, asked } = setup()
		s.want(0, 40)
		s.setQuery(Q({ sorts: [{ field: 'n', dir: 'desc' }] }))
		await tick()
		await tick()
		expect(s.rowAt(0)).toBe('r299')
		const n = asked.length
		src.write([{ row: 'r5', field: 'n', value: 1000 }])
		expect(s.applyChanges([{ row: 'r5', op: 'put', fields: { n: 1000 } }])).toBe(true)
		// Still drawn while it's asked again.
		expect(s.rowAt(0)).toBe('r299')
		await tick()
		await tick()
		expect(asked.length).toBe(n + 1)
		expect(asked[n].count).toBe(true)
		expect(s.rowAt(0)).toBe('r5')
	})

	it('a delete or a row it does not hold changes the count: asked again', async () => {
		const { s, src } = setup()
		s.want(0, 40)
		await tick()
		src.removeRows(['r0'])
		expect(s.applyChanges([{ row: 'r0', op: 'del' }])).toBe(true)
		await tick()
		await tick()
		expect(s.total).toBe(299)
		const id = src.addRow()
		expect(s.applyChanges([{ row: id, op: 'put', fields: { name: 'new' } }])).toBe(true)
		await tick()
		await tick()
		expect(s.total).toBe(300)
	})

	it('a change that comes while a window is on its way wins over that window', async () => {
		const { src } = setup()
		let release!: () => void
		const gate = new Promise<void>((r) => (release = r))
		const slow = new QuerySource('x', FIELDS, { query: async (req) => { const a = answerFromSource(src, req); await gate; return a } }, { pageSize: 50, prefetch: 0 })
		slow.want(0, 40)
		slow.setQuery(Q())
		await tick()
		// The answer was made before the change; the change comes first.
		slow.applyChanges([{ row: 'r4', op: 'put', fields: { name: 'four' } }])
		release()
		await tick()
		await tick()
		expect(slow.cell('r4', 'name').value).toBe('four')
		expect(slow.cell('r5', 'name').value).toBe('row 5')
	})

	it('refreshBodies swaps in a page that changed elsewhere, and leaves one that did not', async () => {
		const bodies: Record<string, unknown> = { r1: { type: 'doc', v: 1 } }
		const src = new MemorySource(structuredClone(FIELDS), [{ id: 'r1', values: { name: 'one', n: 1 } }], { raw: true })
		let asks = 0
		const s = new QuerySource('x', FIELDS, {
			query: async (req) => answerFromSource(src, req),
			records: async (req) => (asks++, { rows: req.ids.map((id) => ({ id, values: { name: 'one', n: 1 } })), labels: {}, bodies: req.body ? Object.fromEntries(req.ids.map((id) => [id, bodies[id] ?? null])) : undefined }),
		})
		expect(s.bodyLoaded('r1')).toBe(false)
		await tick()
		await tick()
		expect(s.body('r1')).toEqual({ type: 'doc', v: 1 })
		s.refreshBodies()
		await tick()
		expect(s.bodyLoaded('r1')).toBe(true)
		bodies.r1 = { type: 'doc', v: 2 }
		s.refreshBodies(['r1'])
		await tick()
		// Gone for a moment, so an editor that read the old page draws again.
		expect(s.bodyLoaded('r1')).toBe(false)
		await tick()
		expect(s.body('r1')).toEqual({ type: 'doc', v: 2 })
		expect(asks).toBeGreaterThanOrEqual(3)
	})

	it('a remembered view state the change could move is asked again when shown', async () => {
		const { s, asked } = setup()
		s.want(0, 40)
		s.setQuery(Q({ search: 'row 1' }))
		await tick()
		s.setQuery(Q())
		await tick()
		s.applyChanges([{ row: 'r1', op: 'put', fields: { name: 'renamed' } }])
		const n = asked.length
		s.setQuery(Q({ search: 'row 1' }))
		await tick()
		expect(asked.length).toBe(n + 1)
	})
})

describe('what a change asks again, and what it wakes', () => {
	const MORE: Field[] = [...FIELDS, { id: 'st', name: 'Status', type: 'choice', options: ['a', 'b'].map((id) => ({ id, label: id })) }, { id: 'to', name: 'To', type: 'ref' }]
	function board(fields = MORE) {
		const src = new MemorySource(structuredClone(MORE), Array.from({ length: 60 }, (_, i) => ({ id: `r${i}`, values: { name: `row ${i}`, n: i, st: 'ab'[i % 2] } })), { raw: true })
		const asked: string[] = []
		const it = { down: false, says: true, besides: null as Record<string, Value> | null }
		const s = new QuerySource(
			'x',
			fields,
			{
				query: async (req) => {
					asked.push(req.group ? 'groups' : req.summaries ? 'sums' : 'rows')
					if (it.down) throw new Error('down')
					return answerFromSource(src, req)
				},
				write: async ({ edits }) => {
					for (const e of edits) src.write([e])
					if (it.besides) {
						for (const { row } of edits) src.write(Object.entries(it.besides).map(([field, value]) => ({ row, field, value })))
						return { rows: edits.map((e) => ({ id: e.row, values: { ...src.data.find((r) => r.id === e.row)!.values } })), labels: {} }
					}
					return { rows: it.says ? edits.map((e) => ({ id: e.row, values: { [e.field]: e.value ?? null } })) : [], labels: {} }
				},
			},
			{ pageSize: 50, prefetch: 0 },
		)
		/** Someone else's change: made there, and told here. */
		const theirs = (row: string, fields: Record<string, Value>) => {
			src.write(Object.entries(fields).map(([field, value]) => ({ row, field, value })))
			return s.applyChanges([{ row, op: 'put', fields }])
		}
		const since = async () => {
			await tick()
			return asked.splice(0)
		}
		return { s, it, theirs, since }
	}
	const SUMS = [{ field: 'n', kind: 'sum' }]
	it('groups and calculations: only for a field they rest on, a row that’s new or gone, or where the server has more to say', async () => {
		const { s, it: server, theirs, since } = board()
		s.arrange({ query: Q({ sorts: [{ field: 'name', dir: 'asc' }] }), group: { field: 'st' }, limit: 100, summaries: SUMS })
		await since()
		s.summarize(Q(), SUMS)
		await since()
		const look = async () => (s.summarize(Q(), SUMS), await since())
		expect(theirs('r1', { n: 5 })).toBe(true)
		expect(await look()).toEqual(['groups', 'sums'])
		expect(s.summarize(Q(), SUMS)).toEqual({ 'n:sum': '1,774' })
		expect(theirs('r1', { st: 'a' })).toBe(true)
		expect(await look()).toEqual(['groups'])
		expect(s.arranged!.groups!.map((g) => g.count)).toEqual([31, 29])
		expect(theirs('r1', { name: 'aaa' })).toBe(true)
		expect(await look()).toEqual(['groups'])
		// The name of the record it points at comes with the answer.
		expect(theirs('r1', { to: 'x' })).toBe(true)
		expect(await look()).toEqual(['groups'])
		// Shown at once, and no group, count, order or sum rests on it.
		const other = board([...MORE, { id: 'note', name: 'Note', type: 'text' }])
		other.s.arrange({ query: Q(), group: { field: 'st' }, limit: 100 })
		await other.since()
		other.s.summarize(Q(), SUMS)
		await other.since()
		expect(other.theirs('r1', { note: 'hi' })).toBe(false)
		other.s.summarize(Q(), SUMS)
		expect(await other.since()).toEqual([])
		expect(other.s.cell('r1', 'note').value).toBe('hi')
		// One saved here that they rest on is in the next answer, whatever the next change is; so is one the server didn't repeat.
		other.s.write([{ row: 'r2', field: 'n', value: 7 }])
		await other.since()
		expect(other.theirs('r1', { note: 'ho' })).toBe(false)
		other.s.summarize(Q(), SUMS)
		expect(await other.since()).toEqual(['sums'])
		other.it.says = false
		other.s.write([{ row: 'r2', field: 'note', value: ' trimmed? ' }])
		await other.since()
		expect(other.theirs('r1', { note: 'he' })).toBe(true)
		expect(await other.since()).toEqual(['groups'])
		expect(other.theirs('r1', { note: 'ha' })).toBe(false)
		// An answer that never came is asked for at the next change.
		server.down = true
		theirs('r1', { st: 'b' })
		await since()
		server.down = false
		expect(theirs('r1', { to: null })).toBe(true)
		expect(await since()).toEqual(['groups'])
		expect(s.applyChanges([{ row: 'r9', op: 'del' }])).toBe(true)
		expect(await look()).toEqual(['groups', 'sums'])
	})
	it('asks once, not without end, for rows that are gone since they were counted, or never were counted', async () => {
		const table = (count: number) => {
			const src = new MemorySource(structuredClone(FIELDS), Array.from({ length: count }, (_, i) => ({ id: `r${i}`, values: { name: `row ${i}`, n: i } })), { raw: true })
			const asked: QueryRequest[] = []
			const at = { down: false }
			const query = async (req: QueryRequest) => {
				asked.push(req)
				if (asked.length > 50) throw new Error('asks without end')
				if (at.down) throw new Error('down')
				return answerFromSource(src, req)
			}
			return { src, asked, at, s: new QuerySource('x', FIELDS, { query }, { pageSize: 10, prefetch: 1 }) }
		}
		const { s, src, asked } = table(60)
		s.want(0, 10)
		await tick()
		src.drop(Array.from({ length: 25 }, (_, i) => `r${i}`))
		asked.length = 0
		s.want(45, 55)
		for (let i = 0; i < 9; i++) await tick()
		// Rows 40 to 59 are gone: that window, and the count.
		expect(asked.map((r) => [r.count, r.windows.length])).toEqual([[false, 1], [true, 0]])
		expect([s.total, s.inFlight]).toEqual([35, 0])
		s.want(28, 35)
		await tick()
		expect(s.rowAt(34)).toBe('r59')

		// The first request, the one with the count, didn't get through.
		const late = table(5)
		late.at.down = true
		late.s.want(0, 10)
		await tick()
		late.at.down = false
		late.s.want(0, 9)
		for (let i = 0; i < 9; i++) await tick()
		expect(late.asked.length).toBeLessThan(5)
		expect([late.s.total, late.s.inFlight, late.s.rows.length]).toEqual([5, 0, 5])
	})
	it('a value the server works out may move with any other', async () => {
		const { s, theirs, since } = board([...MORE, { id: 'twice', name: 'Twice', type: 'number', computed: 'N, twice', readOnly: true }])
		s.arrange({ query: Q(), group: { field: 'st' }, limit: 100 })
		await since()
		expect(theirs('r1', { n: 5 })).toBe(true)
		expect(await since()).toEqual(['groups'])
	})
	const NOTED: Field[] = [...MORE, { id: 'note', name: 'Note', type: 'text' }]
	it('groups in the order of a sum: when that property changes', async () => {
		const { s, theirs, since } = board(NOTED)
		s.arrange({ query: Q(), group: { field: 'st', order: { by: 'summary', field: 'n', kind: 'sum', dir: 'desc' } }, limit: 100 })
		await since()
		expect(s.arranged!.groups!.map((g) => g.key)).toEqual(['b', 'a'])
		expect(theirs('r0', { n: 5000 })).toBe(true)
		expect(await since()).toEqual(['groups'])
		expect(s.arranged!.groups!.map((g) => g.key)).toEqual(['a', 'b'])
		expect(theirs('r0', { note: 'x' })).toBe(false)
	})
	it('what rests on a relation: at any change, as it may be to the record it names', async () => {
		const { s, theirs, since } = board(NOTED)
		s.arrange({ query: Q(), group: { field: 'to' }, limit: 100 })
		await since()
		expect(theirs('r1', { name: 'Renamed' })).toBe(true)
		expect(await since()).toEqual(['groups'])
		const named = Q({ filters: [{ id: 'f', field: 'to', op: 'contains', value: 'row 0' }] })
		s.unarrange()
		s.summarize(named, SUMS)
		await since()
		theirs('r1', { name: 'Again' })
		s.summarize(named, SUMS)
		expect(await since()).toEqual(['sums'])
	})
	it('a value the server changed besides the one saved, and a change that doesn’t say what it was', async () => {
		const { s, it: server, theirs, since } = board(NOTED)
		s.arrange({ query: Q(), group: { field: 'st' }, limit: 100 })
		await since()
		s.summarize(Q(), SUMS)
		await since()
		const look = async () => (s.summarize(Q(), SUMS), await since())
		// The whole row in the answer, with nothing else changed, moves nothing.
		server.besides = {}
		s.write([{ row: 'r1', field: 'note', value: 'one' }])
		await since()
		expect(theirs('r2', { note: 'two' })).toBe(false)
		expect(await look()).toEqual([])
		server.besides = { st: 'a', n: 500 }
		s.write([{ row: 'r1', field: 'note', value: 'three' }])
		await since()
		expect(theirs('r2', { note: 'four' })).toBe(true)
		expect(await look()).toEqual(['groups', 'sums'])
		expect(s.arranged!.groups!.map((g) => g.count)).toEqual([31, 29])
		expect(s.summarize(Q(), SUMS)).toEqual({ 'n:sum': '2,269' })
		expect(s.applyChanges([{ row: 'r2', op: 'put' }])).toBe(true)
		expect(await look()).toEqual(['groups', 'sums'])
		expect(theirs('r2', { note: 'five' })).toBe(false)
		expect(await look()).toEqual([])
	})
	it('what failed, at the next change; what’s searched, at any; what’s filtered, when that changes', async () => {
		const { s, it: server, theirs, since } = board(NOTED)
		const look = async (q: PageQuery) => (s.summarize(q, SUMS), await since())
		s.arrange({ query: Q(), group: { field: 'st' }, limit: 100 })
		await since()
		server.down = true
		theirs('r1', { st: 'a' })
		expect(await since()).toEqual(['groups'])
		expect(await look(Q())).toEqual(['sums'])
		server.down = false
		expect(theirs('r2', { note: 'x' })).toBe(true)
		expect(await look(Q())).toEqual(['groups', 'sums'])
		expect(theirs('r2', { note: 'y' })).toBe(false)
		expect(await look(Q())).toEqual([])
		s.unarrange()
		const found = Q({ search: 'row' })
		expect(await look(found)).toEqual(['sums'])
		theirs('r2', { note: 'row' })
		expect(await look(found)).toEqual(['sums'])
		const inA = Q({ filters: [{ id: 'f', field: 'st', op: 'is', value: 'a' }] })
		expect(await look(inA)).toEqual(['sums'])
		theirs('r2', { note: 'z' })
		expect(await look(inA)).toEqual([])
		theirs('r2', { st: 'b' })
		expect(await look(inA)).toEqual(['sums'])
	})
	it('a calculation shown ends on the newest values, with changes before its answer and answers out of order', async () => {
		const src = new MemorySource(structuredClone(FIELDS), [1, 2, 3].map((n) => ({ id: `r${n}`, values: { name: `row ${n}`, n } })), { raw: true })
		const waiting: (() => void)[] = []
		const query = (req: QueryRequest) => {
			const a = answerFromSource(src, req)
			return req.summaries ? new Promise<typeof a>((r) => waiting.push(() => r(a))) : Promise.resolve(a)
		}
		const s = new QuerySource('x', FIELDS, { query }, { pageSize: 50, prefetch: 0 })
		s.want(0, 3)
		await tick()
		let shown: string | undefined
		const stop = $effect.root(() => {
			$effect(() => void (shown = s.summarize(Q(), SUMS)?.['n:sum']))
		})
		const theirs = (n: number) => {
			src.write([{ row: 'r1', field: 'n', value: n }])
			s.applyChanges([{ row: 'r1', op: 'put', fields: { n } }])
			flushSync()
		}
		flushSync()
		theirs(10)
		theirs(20)
		expect(waiting.length).toBe(3)
		for (const i of [0, 2, 1]) {
			waiting[i]()
			await tick()
			flushSync()
		}
		expect(shown).toBe('25')
		stop()
	})
	it('one value wakes the cells of its row, once; the same rows again wake nothing', async () => {
		const { s, theirs, since } = board()
		s.want(0, 40)
		await since()
		let [cells, places, lists] = [0, 0, 0]
		const counted = () => {
			flushSync()
			const now = [cells, places, lists]
			cells = places = lists = 0
			return now
		}
		const stop = $effect.root(() => {
			$effect(() => (void s.rows, void lists++))
			for (let i = 0; i < 40; i++) {
				$effect(() => (void s.rowAt(i), void places++))
				for (const f of ['name', 'n']) $effect(() => (void s.cell(`r${i}`, f).value, void cells++))
			}
		})
		counted()
		s.write([{ row: 'r3', field: 'n', value: 99 }])
		expect(counted()).toEqual([2, 0, 0])
		// (Its answer says the same.)
		await since()
		expect(counted()).toEqual([0, 0, 0])
		theirs('r3', { n: 99 })
		expect(counted()).toEqual([0, 0, 0])
		theirs('r4', { name: 'four' })
		expect(counted()).toEqual([2, 0, 0])
		s.open('r5')
		await since()
		expect(counted()).toEqual([0, 0, 0])
		void s.resync()
		await since()
		expect(counted()[0]).toBe(0)
		stop()
	})
	it('a list the app changed in place wakes its row when it’s sent again, and reads as the app has it', async () => {
		// (One short enough to be compared by, and one that isn't.)
		for (const many of [1, 500]) {
			const tags = Array.from({ length: many }, (_, i) => `t${i}`)
			const values = { name: 'one', tags }
			const s = new QuerySource('x', [...FIELDS, { id: 'tags', name: 'Tags', type: 'multi', options: [] }], { query: async (req) => ({ total: 1, windows: req.windows.map(() => ({ rows: [{ id: 'r', values }] })), labels: {} }) }, { pageSize: 50, prefetch: 0 })
			s.want(0, 1)
			await tick()
			let drawn = 0
			const stop = $effect.root(() => {
				$effect(() => void (drawn = (s.cell('r', 'tags').value as string[]).length))
			})
			flushSync()
			tags.push('more')
			expect((s.cell('r', 'tags').value as string[]).length).toBe(many + 1)
			void s.resync()
			await tick()
			flushSync()
			expect(drawn).toBe(many + 1)
			stop()
		}
	})
})

describe('QuerySource with its own row cache (`rows`)', () => {
	it('draws what’s written in one that says nothing of its changes', async () => {
		const map = new Map<string, Record<string, Value>>()
		const s = new QuerySource('x', FIELDS, { query: async (req) => ({ total: 1, windows: req.windows.map(() => ({ rows: [{ id: 'r', values: { name: 'one' } }] })), labels: {} }), write: async () => ({ rows: [], labels: {} }) }, { pageSize: 50, prefetch: 0, rows: map })
		s.want(0, 1)
		await tick()
		let drawn: Value = null
		const stop = $effect.root(() => {
			$effect(() => void (drawn = s.cell(s.rowAt(0)!, 'name').value))
		})
		flushSync()
		s.write([{ row: 'r', field: 'name', value: 'two' }])
		flushSync()
		expect(drawn).toBe('two')
		await tick()
		s.applyChanges([{ row: 'r', op: 'put', fields: { name: 'three' } }])
		flushSync()
		expect(drawn).toBe('three')
		stop()
	})

	it('keeps window rows, outside changes and evictions in the cache given, and asks it to track each cell read', async () => {
		const src = new MemorySource(structuredClone(FIELDS), Array.from({ length: 300 }, (_, i) => ({ id: `r${i}`, values: { name: `row ${i}`, n: i } })), { raw: true })
		const map = new Map<string, Record<string, Value>>()
		const tracked: string[] = []
		const rows = {
			get: (r: string) => map.get(r),
			set: (r: string, v: Record<string, Value>) => map.set(r, v),
			has: (r: string) => map.has(r),
			delete: (r: string) => map.delete(r),
			keys: () => [...map.keys()],
			get size() {
				return map.size
			},
			track: (r: string, f: string) => tracked.push(`${r}.${f}`),
		}
		const s = new QuerySource('x', FIELDS, { query: async (req) => answerFromSource(src, req) }, { pageSize: 50, prefetch: 0, maxPages: 3, cache: 0, rows })
		s.want(0, 40)
		await tick()
		expect(map.get('r3')).toEqual({ name: 'row 3', n: 3 })
		expect(s.cell('r3', 'n').value).toBe(3)
		expect(tracked).toEqual(['r3.n'])
		// The app's store changes a row: the source reads it from there.
		map.set('r3', { name: 'row 3', n: 33 })
		expect(s.cell('r3', 'n').value).toBe(33)
		s.applyChanges([{ row: 'r4', op: 'put', fields: { n: 44 } }])
		expect(map.get('r4')?.n).toBe(44)
		s.applyChanges([{ row: 'r5', op: 'del' }])
		expect(map.has('r5')).toBe(false)
		expect(s.valuesHeld).toBe(map.size)
	})
})
