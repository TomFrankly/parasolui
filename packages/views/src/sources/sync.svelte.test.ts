// syncWrites, an optimistic update: each value change shows at once and is sent; its cells
// are marked pending while it saves and failed when it didn't, and Revert writes the saved value back.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import { SAVED_MARK_MS, SyncTracker } from '@parasolui/ui/sync'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from './memory.svelte'
import { syncWrites } from './sync.svelte'
import { makeView } from '../core'
import type { Edit, Field, Value } from '../core/model'
import { loadAll } from '../load-all'

// The layouts, the page's editor and the rich text field load on first use; these tests draw them at once.
beforeAll(loadAll)

afterEach(cleanup)

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'effort', name: 'Effort', type: 'number' },
]
const make = () =>
	new MemorySource(
		structuredClone(FIELDS),
		['a', 'b'].map((id, i) => ({ id, values: { name: id.toUpperCase(), effort: i + 1 } })),
	)

function deferred() {
	let resolve!: () => void
	let reject!: (e: unknown) => void
	const promise = new Promise<void>((res, rej) => ((resolve = res), (reject = rej)))
	return { promise, resolve, reject }
}
const settle = async () => {
	for (let i = 0; i < 4; i++) await tick()
	flushSync()
}

/** `RUNS=1000` looks further. */
const RUNS = Number((globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env.RUNS ?? 30)

describe('syncWrites', () => {
	it('sends each change with its values and marks the cells pending until saved', async () => {
		const sync = new SyncTracker({ online: () => true })
		const d = deferred()
		const save = vi.fn((_: Edit[]) => d.promise)
		const { source } = syncWrites(make(), { sync, save })
		source.write([{ row: 'a', field: 'effort', value: 5 }])
		expect(save).toHaveBeenCalledWith([{ row: 'a', field: 'effort', value: 5 }])
		expect(source.sync.cellState('a', 'effort')).toBe('pending')
		expect(source.sync.cellState('b', 'effort')).toBeUndefined()
		d.resolve()
		await settle()
		expect(source.sync.cellState('a', 'effort')).toBe('saved')
		expect(sync.state).toBe('saved')
		sync.destroy()
	})

	it('sends an undo too, after the change it undoes', async () => {
		const sync = new SyncTracker({ online: () => true })
		const save = vi.fn(async (_: Edit[]) => {})
		const { source } = syncWrites(make(), { sync, save })
		source.write([{ row: 'a', field: 'effort', value: 5 }])
		source.undo()
		await vi.waitFor(() => expect(save).toHaveBeenLastCalledWith([{ row: 'a', field: 'effort', value: 1 }]))
		sync.destroy()
	})

	it('keeps an edit that failed on screen when the rows load again, and Revert takes what loaded', async () => {
		const sync = new SyncTracker({ online: () => true })
		const save = vi.fn(async (_: Edit[]) => {
			throw new Error('nope')
		})
		const { source } = syncWrites(make(), { sync, save })
		source.write([{ row: 'a', field: 'effort', value: 5 }])
		await vi.waitFor(() => expect(sync.failed).toBe(1))
		source.load([{ id: 'a', values: { name: 'A', effort: 9 } }])
		expect(source.data[0].values.effort).toBe(5)
		expect(save).toHaveBeenCalledTimes(1)
		sync.revert()
		expect(source.data[0].values.effort).toBe(9)
		sync.destroy()
	})

	it.each([
		['another row comes in', (s: MemorySource) => s.put([{ id: 'b', values: { name: 'B', effort: 8 } }]), 1],
		['its row comes in, with another value', (s: MemorySource) => s.put([{ id: 'a', values: { name: 'A', effort: 9 } }]), 9],
		['its row comes in with nothing there', (s: MemorySource) => s.put([{ id: 'a', values: { name: 'A' } }]), undefined],
		['its row comes in, saying what was typed', (s: MemorySource) => s.put([{ id: 'a', values: { name: 'A', effort: 5 } }]), 5],
		['all rows are given again, another one changed', (s: MemorySource) => s.refresh([{ id: 'a', values: { name: 'A', effort: 1 } }, { id: 'b', values: { name: 'B', effort: 8 } }]), 1],
		['all rows are given again, saying what’s shown', (s: MemorySource) => s.refresh([{ id: 'a', values: { name: 'A', effort: 5 } }, { id: 'b', values: { name: 'B', effort: 2 } }]), 5],
		['another row goes', (s: MemorySource) => s.drop(['b']), 1],
		['another row’s page comes in', (s: MemorySource) => s.setBody('b', null, { outside: true }), 1],
	])('an edit that failed goes back to what’s saved, when meanwhile %s', async (_, come, effort) => {
		for (const raw of [false, true]) {
			const sync = new SyncTracker({ online: () => true })
			const rows = ['a', 'b'].map((id, i) => ({ id, values: { name: id.toUpperCase(), effort: i + 1 } }))
			const { source, stop } = syncWrites(new MemorySource(structuredClone(FIELDS), rows, { raw }), {
				sync,
				save: async () => {
					throw new Error('nope')
				},
			})
			source.write([{ row: 'a', field: 'effort', value: 5 }])
			await vi.waitFor(() => expect(sync.failed).toBe(1))
			come(source)
			expect(source.data[0].values.effort).toBe(5)
			sync.revert()
			expect(source.data[0].values.effort).toBe(effort)
			stop()
			sync.destroy()
		}
	})

	it('Revert leaves alone a cell typed over since, and Retry ends on the newest values', async () => {
		const sync = new SyncTracker({ online: () => true })
		let down = true
		const server: Record<string, unknown> = {}
		const { source } = syncWrites(make(), {
			sync,
			save: async (edits) => {
				if (down) throw new Error('nope')
				for (const e of edits) server[`${e.row}.${e.field}`] = e.value
			},
		})
		source.write([
			{ row: 'a', field: 'effort', value: 5 },
			{ row: 'b', field: 'effort', value: 6 },
		])
		await vi.waitFor(() => expect(sync.failed).toBe(1))
		down = false
		source.write([{ row: 'a', field: 'effort', value: 7 }])
		await vi.waitFor(() => expect(server['a.effort']).toBe(7))
		expect(sync.failed).toBe(1)
		sync.retry()
		await vi.waitFor(() => expect(server).toEqual({ 'a.effort': 7, 'b.effort': 6 }))
		await vi.waitFor(() => expect(sync.failed).toBe(0))
		down = true
		source.write([{ row: 'a', field: 'effort', value: 8 }])
		await vi.waitFor(() => expect(sync.failed).toBe(1))
		sync.revert()
		expect(source.data[0].values.effort).toBe(7)
		sync.destroy()
	})

	it('at random, among rows added, moved and deleted: Revert ends on what the server has', async () => {
		for (let seed = 1; seed <= RUNS; seed++) {
			let n = seed
			const random = () => ((n = (n * 16807) % 2147483647), n / 2147483647)
			const one = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]
			const sync = new SyncTracker({ online: () => true })
			const start = Array.from({ length: 6 }, (_, i) => ({ id: `r${i}`, values: { name: `R${i}`, effort: i } as Record<string, Value> }))
			const server = new Map(structuredClone(start).map((r) => [r.id, r.values]))
			let down = false
			const { source } = syncWrites(new MemorySource(structuredClone(FIELDS), start, { raw: seed % 2 === 0 }), {
				sync,
				save: async (edits) => {
					await Promise.resolve()
					if (down) throw new Error('nope')
					for (const e of edits) {
						if (e.revert) delete server.get(e.row)?.[e.field]
						else (server.get(e.row) ?? server.set(e.row, {}).get(e.row)!)[e.field] = e.value ?? null
					}
				},
			})
			for (let i = 0; i < 40; i++) {
				const [roll, row] = [random(), one(source.data).id]
				if (roll < 0.5) source.write([0, 1].map(() => ({ row: one(source.data).id, field: one(['name', 'effort']), ...(random() < 0.2 ? { revert: true } : { value: i }) })))
				else if (roll < 0.6) source.moveRows([row], Math.floor(random() * source.data.length))
				else if (roll < 0.65 && source.data.length > 2) source.removeRows([row])
				else if (roll < 0.7) source.addRow(0)
				else if (roll < 0.8 && !sync.saving) {
					// Another device's change.
					const values = { ...server.get(row), name: `else ${i}` }
					server.set(row, structuredClone(values))
					// Told alone, or among all there is.
					if (random() < 0.5) source.put([{ id: row, values }])
					else source.refresh(source.rows.map((id) => ({ id, values: structuredClone(server.get(id) ?? {}) })))
				} else if (roll < 0.9) down = !down
				if (random() < 0.7) await settle()
			}
			while (sync.saving) await settle()
			sync.revert()
			for (const r of source.data) expect(source.raw ? r.values : $state.snapshot(r.values), `seed ${seed}, ${r.id}`).toEqual(server.get(r.id) ?? {})
			sync.destroy()
		}
	})

	it('sends what’s shown when rows were loaded with one twice, and takes back an edit in a row the app moved', async () => {
		for (const raw of [true, false]) {
			const rows = (...ids: string[]) => ids.map((id, i) => ({ id, values: { name: id, effort: i } }))
			const sync = new SyncTracker({ online: () => true })
			let down = false
			const save = vi.fn(async (_: Edit[]) => {
				if (down) throw new Error('nope')
			})
			const { source } = syncWrites(new MemorySource(structuredClone(FIELDS), rows('a', 'b'), { raw }), { sync, save })
			source.write([{ row: 'a', field: 'effort', value: 2 }])
			await settle()
			source.load(rows('a', 'b', 'a'))
			source.write([{ row: 'a', field: 'effort', value: 5 }])
			await settle()
			expect(source.cell('a', 'effort').value).toBe(5)
			expect(save).toHaveBeenLastCalledWith([{ row: 'a', field: 'effort', value: 5 }])
			source.load(rows('a', 'b'))
			down = true
			source.write([{ row: 'b', field: 'effort', value: 9 }])
			await vi.waitFor(() => expect(sync.failed).toBe(1))
			source.data.unshift(...rows('c'))
			sync.revert()
			expect(source.data.find((r) => r.id === 'b')!.values.effort).toBe(1)
			sync.destroy()
		}
	})

	it('takes a list back as it was saved, though the app changed the list itself', async () => {
		const sync = new SyncTracker({ online: () => true })
		const fields: Field[] = [...structuredClone(FIELDS), { id: 'tags', name: 'Tags', type: 'multi', options: [] }]
		const { source } = syncWrites(new MemorySource(fields, [{ id: 'a', values: { name: 'A', tags: ['x'] } }], { raw: true }), { sync, save: () => Promise.reject(new Error('nope')) })
		const tags = source.data[0].values.tags as string[]
		tags.push('y')
		source.write([{ row: 'a', field: 'tags', value: [...tags, 'z'] }])
		await vi.waitFor(() => expect(sync.failed).toBe(1))
		sync.revert()
		expect(source.cell('a', 'tags').value).toEqual(['x'])
		sync.destroy()
	})

	it('counts a row the app changed by itself as saved at the next change from outside', async () => {
		for (const raw of [true, false]) {
			const sync = new SyncTracker({ online: () => true })
			const { source } = syncWrites(new MemorySource(structuredClone(FIELDS), [1, 2, 3].map((i) => ({ id: `r${i}`, values: { name: `R${i}`, effort: i } })), { raw }), { sync, save: () => Promise.reject(new Error('nope')) })
			source.data[1].values.effort = 20
			source.put([{ id: 'r1', values: { name: 'else' } }])
			source.write([{ row: 'r2', field: 'effort', value: 5 }])
			await settle()
			sync.revert()
			expect(source.data[1].values.effort).toBe(20)
			sync.destroy()
		}
	})

	it('keeps a failed value marked, and Revert writes the saved value back without sending it', async () => {
		const sync = new SyncTracker({ online: () => true })
		const save = vi.fn(async (_: Edit[]) => {
			throw new Error('nope')
		})
		const { source } = syncWrites(make(), { sync, save })
		source.write([{ row: 'a', field: 'effort', value: 5 }])
		await settle()
		expect(source.cell('a', 'effort').value).toBe(5)
		expect(source.sync.cellState('a', 'effort')).toBe('failed')
		sync.revert()
		expect(source.cell('a', 'effort').value).toBe(1)
		expect(source.sync.cellState('a', 'effort')).toBeUndefined()
		expect(save).toHaveBeenCalledOnce()
		sync.destroy()
	})

	it('marks the table cell: dimmed while saving, a red corner when it failed', async () => {
		const sync = new SyncTracker({ online: () => true })
		const d = deferred()
		const { source } = syncWrites(make(), { sync, save: () => d.promise })
		const view = $state(makeView(source.fields, { kind: 'table' }))
		render(ViewHost, { source, view })
		const mark = () => document.querySelector('[data-cell][data-row="a"][data-field="effort"] [data-testid="sync-mark"]') as HTMLElement | null
		expect(mark()).toBeNull()
		source.write([{ row: 'a', field: 'effort', value: 5 }])
		await settle()
		expect(mark()?.dataset.sync).toBe('pending')
		// The cell itself says it's saving (its value dims), not a :has() rule over the whole page.
		const host = () => document.querySelector('[data-cell][data-row="a"][data-field="effort"]')!
		expect(host().hasAttribute('data-sync-pending')).toBe(true)
		d.reject(new Error('nope'))
		await settle()
		expect(mark()?.dataset.sync).toBe('failed')
		expect(host().hasAttribute('data-sync-pending')).toBe(false)
		expect(mark()?.textContent).toBe('Couldn’t save')
		sync.revert()
		await settle()
		expect(mark()).toBeNull()
		sync.destroy()
	})

	it('ticks the table cell once its save went through, then takes the tick away', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
		try {
			const sync = new SyncTracker({ online: () => true })
			const d = deferred()
			const { source } = syncWrites(make(), { sync, save: () => d.promise })
			const view = $state(makeView(source.fields, { kind: 'table' }))
			render(ViewHost, { source, view })
			const mark = () => document.querySelector('[data-cell][data-row="a"][data-field="effort"] [data-testid="sync-mark"]') as HTMLElement | null
			source.write([{ row: 'a', field: 'effort', value: 5 }])
			d.resolve()
			await settle()
			expect(mark()?.dataset.sync).toBe('saved')
			expect(mark()?.textContent).toBe('Saved')
			vi.advanceTimersByTime(SAVED_MARK_MS)
			await settle()
			expect(mark()).toBeNull()
			sync.destroy()
		} finally {
			vi.useRealTimers()
		}
	})
})
