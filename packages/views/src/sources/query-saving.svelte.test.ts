// How QuerySource saves: refused or not reached, pages changed in two places, signing out, and what earlier versions of the kit left.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SaveRefused } from '@parasolui/ui/unsaved'
import type { Edit, Field, Value } from '../core/model'
import type { PictureValue } from '../core/picture'
import { QuerySource, type QuerySourceOptions, type QueryTransport } from './query.svelte'

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'note', name: 'Note', type: 'text' },
]
const page = (...texts: string[]) => ({ type: 'doc', content: texts.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })) })
const copy = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)))
type Row = Record<string, Value>

/** A database; `fail` is what its next saves throw, `ms` how long each takes. */
const database = () => {
	const db = { rows: new Map<string, Row>(['a', 'b'].map((id) => [id, { name: id.toUpperCase() }])), pages: new Map<string, unknown>(), fail: null as unknown, ms: 0, writes: [] as Edit[][], reads: 0 }
	const save = async (apply: () => void) => {
		if (db.ms) await new Promise((r) => setTimeout(r, db.ms))
		if (db.fail) throw db.fail
		apply()
	}
	const rows = (ids: string[]) => ids.filter((id) => db.rows.has(id)).map((id) => ({ id, values: copy(db.rows.get(id)!) }))
	const transport: QueryTransport = {
		query: async () => ({ total: db.rows.size, windows: [{ rows: rows([...db.rows.keys()]) }], labels: {} }) as never,
		records: async ({ ids, body }) => (db.reads++, { rows: rows(ids), labels: {}, ...(body ? { bodies: Object.fromEntries(ids.map((id) => [id, copy(db.pages.get(id) ?? null)])) } : {}) }),
		write: async ({ edits }) => {
			const sent = copy(edits)
			db.writes.push(sent)
			await save(() => sent.forEach((e) => db.rows.has(e.row) && db.rows.set(e.row, { ...db.rows.get(e.row), [e.field]: e.value ?? null })))
			return { rows: rows([...new Set(sent.map((e) => e.row))]), labels: {} }
		},
		saveBody: ({ row, doc }) => {
			const sent = copy(doc)
			return save(() => db.pages.set(row, sent))
		},
	}
	return { db, transport }
}
const open: QuerySource[] = []
const start = async (transport: QueryTransport, options: QuerySourceOptions = {}) => {
	const s = new QuerySource('app', structuredClone(FIELDS), transport, options)
	open.push(s)
	s.want(0, 10)
	await vi.advanceTimersByTimeAsync(0)
	await s.loadBody('a')
	return s
}
const pass = (ms = 0) => vi.advanceTimersByTimeAsync(ms)
const asks = () => {
	const e = new Event('beforeunload', { cancelable: true })
	window.dispatchEvent(e)
	return e.defaultPrevented
}
const name = (row: string, value: string): Edit[] => [{ row, field: 'name', value }]

beforeEach(() => {
	localStorage.clear()
	vi.useFakeTimers()
})
afterEach(() => {
	for (const s of open.splice(0)) s.stop()
	vi.useRealTimers()
})

describe('a save that is refused, or didn’t get there', () => {
	it('counts every change as unsaved from the moment it’s made, also one that waits behind another', async () => {
		const later = () => new Promise<void>((r) => setTimeout(r, 1000))
		type Way = [string, (s: QuerySource, n: number) => unknown]
		const ways: Way[] = [
			['a value', (s, n) => s.write(name('a', `v${n}`))],
			['a page', (s, n) => s.setBody('a', page(`v${n}`))],
			['a property', (s, n) => s.updateField!('name', { name: `v${n}` })],
			['a picture', (s) => s.putImage!('a', 'note', null)],
		]
		for (const [what, change] of ways) {
			const { db, transport } = database()
			db.ms = 1000
			const s = await start({ ...transport, saveField: later, putImage: async () => (await later(), null) })
			expect([what, s.unsaved, asks()]).toEqual([what, false, false])
			void change(s, 1)
			expect([what, s.unsaved, asks()]).toEqual([what, true, true])
			// The first is on its way, and the second waits for it.
			await pass(700)
			void change(s, 2)
			expect([what, s.unsaved, asks()]).toEqual([what, true, true])
			// The first is answered: the second still counts.
			await pass(700)
			expect([what, s.unsaved, asks()]).toEqual([what, true, true])
			await pass(20_000)
			expect([what, s.unsaved, asks(), s.error]).toEqual([what, false, false, null])
			s.stop()
		}
	})

	it('keeps a value that didn’t get there on screen, and sends it until it does', async () => {
		const { db, transport } = database()
		const s = await start(transport)
		db.fail = new Error('offline')
		s.write(name('a', 'Plan'))
		await pass(100)
		expect([s.cell('a', 'name').value, s.error, s.unsaved, asks()]).toEqual(['Plan', "Couldn't save: offline", true, true])
		db.fail = null
		await pass(1000)
		expect([db.rows.get('a')!.name, s.error, s.unsaved, asks()]).toEqual(['Plan', null, false, false])
		s.undo()
		await pass()
		expect(db.rows.get('a')!.name).toBe('A')
	})
	it.each(['SaveRefused', 'false'])('takes a refused value back (%s), and keeps it as a copy', async (how) => {
		const { db, transport } = database()
		const s = await start(how === 'false' ? { ...transport, write: async (w) => (db.fail ? false : transport.write!(w)) } : transport)
		s.write(name('a', 'Fine'))
		await pass()
		db.fail = new SaveRefused('Not allowed')
		s.write(name('a', 'Refused'))
		await pass()
		expect(s.cell('a', 'name').value).toBe('Fine')
		expect(s.error).toMatch(/Couldn't save/)
		expect(s.copies.list).toMatchObject([{ of: 'a', label: 'Fine', why: 'refused', value: { values: { name: 'Refused' } } }])
		db.fail = null
		// Undo takes back the edit before, not the refused one.
		s.undo()
		await pass(60_000)
		expect([db.rows.get('a')!.name, s.canUndo, s.error]).toEqual(['A', false, null])
	})
	it('a refused page stays on screen, with a copy, and isn’t sent again until it changes', async () => {
		const { db, transport } = database()
		const s = await start(transport)
		db.fail = new SaveRefused('Too long')
		s.setBody('a', page('text'))
		await pass(5000)
		expect(s.body('a')).toEqual(page('text'))
		expect([s.error, s.unsaved, s.copies.list[0].why]).toEqual(["Couldn't save: Too long", false, 'refused'])
		db.fail = null
		s.setBody('a', page('tex'))
		await pass(5000)
		expect([db.pages.get('a'), s.error]).toEqual([page('tex'), null])
	})
	it('sends one request at a time, each value as it is by then', async () => {
		const { db, transport } = database()
		const s = await start(transport)
		db.ms = 100
		for (const v of ['1', '12', '123']) s.write(name('a', v))
		s.write(name('b', 'x'))
		expect(db.writes).toHaveLength(1)
		await pass(500)
		expect(db.writes.map((w) => w.map((e) => e.value))).toEqual([['1'], ['123', 'x']])
		expect([db.rows.get('a')!.name, db.rows.get('b')!.name]).toEqual(['123', 'x'])
	})
	it('one request never answered doesn’t hold up other values', async () => {
		const { db, transport } = database()
		let first = true
		const s = await start({ ...transport, write: (w) => (first ? ((first = false), new Promise(() => {})) : transport.write!(w)) })
		s.write(name('a', 'lost'))
		s.write(name('b', 'fine'))
		await pass(16_000)
		expect(db.rows.get('b')!.name).toBe('fine')
		expect(s.unsaved).toBe(true)
	})
	it('a picture and a property’s setting are sent until they’re there', async () => {
		const { transport } = database()
		let down = true
		const got: unknown[] = []
		const take = async (v: unknown) => {
			if (down) throw new Error('offline')
			got.push(v)
			return null as never
		}
		const s = await start({ ...transport, saveField: (w) => take(w.patch), putImage: async (w) => (await take(w.file), 'stored') })
		s.updateField!('name', { name: 'Title' })
		s.updateField!('name', { description: 'What it’s called' })
		void s.putImage!('a', 'note', { src: 'x' } as unknown as PictureValue)
		await pass(100)
		expect([s.error, asks()]).toEqual(['offline', true])
		down = false
		await pass(5000)
		expect(got).toEqual([{ name: 'Title', description: 'What it’s called' }, { src: 'x' }])
		expect([s.cell('a', 'note').value, s.error, asks()]).toEqual(['stored', null, false])
	})
})

describe('changed here and elsewhere', () => {
	it('puts two people’s changes to one page together, and keeps the other version of a block both changed', async () => {
		const { db, transport } = database()
		db.pages.set('a', page('one', 'two'))
		const s = await start(transport)
		s.setBody('a', page('one, mine', 'two'))
		db.pages.set('a', page('one', 'two, theirs'))
		s.refreshBodies(['a'])
		await pass(5000)
		expect(s.body('a')).toEqual(page('one, mine', 'two, theirs'))
		expect(db.pages.get('a')).toEqual(page('one, mine', 'two, theirs'))
		expect(s.copies.list).toEqual([])
		s.setBody('a', page('one, mine again', 'two, theirs'))
		db.pages.set('a', page('one, theirs', 'two, theirs'))
		s.refreshBodies(['a'])
		await pass(5000)
		expect(db.pages.get('a')).toEqual(page('one, mine again', 'two, theirs'))
		expect(s.copies.list).toMatchObject([{ of: 'a', why: 'changed', value: { body: page('one, theirs', 'two, theirs') } }])
	})
	it('looks at a page read a while ago before the first save over it', async () => {
		const { db, transport } = database()
		db.pages.set('a', page('one', 'two'))
		const s = await start(transport)
		await pass(60_000)
		db.pages.set('a', page('one', 'two, from the phone'))
		s.setBody('a', page('one, mine', 'two'))
		await pass(5000)
		expect(db.pages.get('a')).toEqual(page('one, mine', 'two, from the phone'))
		expect(s.body('a')).toEqual(db.pages.get('a'))
		const reads = db.reads
		s.setBody('a', page('one, mine!', 'two, from the phone'))
		await pass(5000)
		expect(db.reads).toBe(reads)
	})
	it('this tab’s own save coming back changes nothing', async () => {
		const { db, transport } = database()
		const s = await start(transport)
		s.setBody('a', page('one'))
		await pass(700)
		s.setBody('a', page('one two'))
		s.refreshBodies(['a'])
		await pass(50)
		expect([s.bodyLoaded('a'), s.body('a')]).toEqual([true, page('one two')])
		await pass(5000)
		expect([db.pages.get('a'), s.copies.list]).toEqual([page('one two'), []])
	})
	it('a row deleted elsewhere while its page is typed in: the words are in a copy', async () => {
		const { transport } = database()
		const s = await start(transport)
		s.setBody('a', page('an hour of work'))
		s.applyChanges([{ row: 'a', op: 'del' }])
		await pass(5000)
		expect(s.copies.list).toMatchObject([{ of: 'a', label: 'A', why: 'gone', value: { body: page('an hour of work') } }])
		expect([s.unsaved, asks()]).toEqual([false, true])
		s.copies.discard()
		expect(asks()).toBe(false)
	})
})

describe('keepUnsaved', () => {
	it('sends what an earlier version of the kit left', async () => {
		const { db, transport } = database()
		db.rows.set('a', { name: 'one' })
		localStorage.setItem('k:unsaved:old', JSON.stringify([
			{ id: 'write:1', at: 1, value: { edits: name('a', 'one'), back: name('a', 'A') } },
			{ id: 'write:2', at: 2, value: { edits: name('a', 'two'), back: name('a', 'one') } },
			{ id: 'body:b', at: 3, value: { body: { row: 'b', doc: page('typed'), had: [null] } } },
		]))
		const s = await start(transport, { keepUnsaved: 'k' })
		expect([db.rows.get('a')!.name, db.pages.get('b')]).toEqual(['two', page('typed')])
		expect([Object.keys(localStorage), s.error]).toEqual([[], null])
	})
	it('what can’t go in is kept: a row deleted since, a value changed since', async () => {
		const { db, transport } = database()
		db.rows.set('a', { name: 'theirs' })
		localStorage.setItem('k:unsaved:x', JSON.stringify([
			{ id: 'cell:1', at: 1, value: { edits: name('a', 'mine'), back: name('a', 'A'), had: ['A'] } },
			{ id: 'body:z', at: 2, value: { body: { row: 'z', doc: page('typed'), had: [null] } } },
		]))
		const s = await start(transport, { keepUnsaved: 'k' })
		expect(db.rows.get('a')!.name).toBe('theirs')
		expect(s.copies.list.map((c) => [c.of, c.why])).toEqual([['z', 'gone'], ['a', 'changed']])
		expect(localStorage.getItem('k:unsaved:x')).toBe(null)
	})
	it('clear() leaves nothing in this browser, and settles once a save on its way is answered', async () => {
		const { db, transport } = database()
		const s = await start(transport, { keepUnsaved: 'k' })
		db.ms = 500
		s.write(name('a', 'private'))
		s.setBody('b', page('private'))
		window.dispatchEvent(new Event('pagehide'))
		localStorage.setItem('k:unsaved:other', JSON.stringify([{ id: 'body:b', at: 1, value: { body: { row: 'b', doc: page('private'), had: [null] } } }]))
		let done = false
		void s.clear().then(() => (done = true))
		await pass(100)
		expect(done).toBe(false)
		await pass(1000)
		expect(done).toBe(true)
		expect([Object.keys(localStorage), s.unsaved, s.error]).toEqual([[], false, null])
	})
})
