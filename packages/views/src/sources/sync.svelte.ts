/**
 * Sends a MemorySource's value changes to where they're kept (a server, a file), through a
 * SyncTracker (`@parasolui/ui/sync`), and marks the cells while they save (optimistic).
 *
 *   const sync = new SyncTracker({ toaster })
 *   const { source } = syncWrites(new MemorySource(FIELDS, rows), { sync, save: (edits) => api.patch(edits) })
 *   <ViewHost {source} … />  <SyncStatus {sync} />
 *
 * Every change to stored values (an edit, a paste, a fill, an undo) shows at once, as always, and
 * runs one save with its values (`Edit`s: a value, or `revert` for a value taken away). While it
 * saves, its cells are marked pending (their values dimmed); if it fails they're marked failed (a
 * red corner, as Google Sheets marks an error), the tracker's toast offers Retry and Revert, and
 * Revert writes the last saved values back. Offline, saves wait and go when the browser is back.
 *
 * Only values: rows added or removed, fields and pages are the app's to save (`sync.run`). Changes
 * that came from outside (`source.load`, `source.put`) are taken as saved, except in a cell whose edit is still
 * waiting or failed: the edit stays on screen. Revert leaves alone a cell changed again since.
 */
import { sameValue } from '@parasolui/ui/merge-values'
import type { SyncTracker } from '@parasolui/ui/sync'
import type { CellSync, Edit, Value } from '../core/model'
import { GIVEN, type MemoryRow, type MemorySource } from './memory.svelte'

export type SyncWritesOptions = {
	sync: SyncTracker
	/** Sends one change's values. Throw (or reject) when they didn't save. */
	save: (edits: Edit[]) => unknown
}

/** The tracker's key for one cell. */
export const cellKey = (row: string, field: string) => `${row}\u001f${field}`

export function syncWrites<S extends MemorySource>(source: S, { sync, save }: SyncWritesOptions): { source: S & { readonly sync: CellSync }; stop: () => void } {
	// What's saved, by row and field (missing: no stored value).
	const saved = new Map<string, Record<string, Value>>()
	const keep = (rows: MemoryRow[]) => {
		for (const r of rows) {
			// (A raw source's rows are plain: only their lists and other objects take more than a spread.)
			const values = source.raw ? { ...r.values } : ($state.snapshot(r.values) as Record<string, Value>)
			if (source.raw) for (const k in values) if (typeof values[k] === 'object' && values[k]) values[k] = $state.snapshot(values[k]) as Value
			saved.set(r.id, values)
		}
	}
	keep(source.data)

	const cells: CellSync = { cellState: (row, field) => sync.mark(cellKey(row, field)) }
	Object.defineProperty(source, 'sync', { value: cells, configurable: true })

	/** Each cell's newest edit that hasn't saved. */
	const unsaved = new Map<string, Edit>()
	/** Where each row was, last it was looked for; and whether that's since the last change. */
	let places = new Map<string, number>()
	let fresh = false
	/** The list they are places in: another one may have an id twice, and the later of the two is the row that's shown. */
	let list: MemoryRow[] | undefined
	const rowOf = (id: string): MemoryRow | undefined => {
		const data = source.data
		if (data !== list) [list, places, fresh] = [data, new Map(), false]
		for (;;) {
			const at = places.get(id)
			const r = at === undefined ? undefined : data[at]
			if (r?.id === id) return r
			// (Rows an app set by itself come with no change.)
			if (fresh) return data.find((r) => r.id === id)
			places = new Map(data.map((r, i) => [r.id, i]))
			fresh = true
		}
	}
	const shows = (e: Edit) => {
		const r = rowOf(e.row)
		if (!r) return false
		return Object.hasOwn(r.values, e.field) ? !e.revert && sameValue($state.snapshot(r.values[e.field]), e.value) : !!e.revert
	}

	/** Rows come from outside: what they say of a cell whose edit is still waiting is what's saved there, also when it's what's shown and no change tells of it. */
	const given = (rows: readonly MemoryRow[]) => {
		if (!unsaved.size) return
		const by = new Map(rows.map((r) => [r.id, r]))
		for (const { row, field } of unsaved.values()) {
			const r = by.get(row)
			if (r) keepCell(row, field, r.values)
		}
	}
	/** What's saved in one cell is what `from` has there. */
	const keepCell = (row: string, field: string, from: Record<string, Value> | undefined) => {
		const was = saved.get(row) ?? {}
		if (from && Object.hasOwn(from, field)) was[field] = $state.snapshot(from[field]) as Value
		else delete was[field]
		saved.set(row, was)
	}

	let reverting = false
	/** Changes the source without sending it. */
	const quietly = (change: () => void) => {
		reverting = true
		try {
			change()
		} finally {
			reverting = false
		}
	}
	source[GIVEN].add(given)
	const stop = source.subscribe((change) => {
		fresh = false
		// (Undo puts in a list of its own, with the same ids.)
		if (change.step === 'undo' || change.step === 'redo') list = source.data
		if (reverting) return
		if (change.outside) {
			// (In a cell whose edit is still waiting, what's shown isn't what's saved.)
			const waiting = [...unsaved.values()].map((e) => ({ ...e, was: saved.get(e.row) }))
			keep(change.rows ? change.rows.map(rowOf).filter((r) => !!r) : source.data)
			for (const { row, field, was } of waiting) if (saved.get(row) !== was) keepCell(row, field, was)
			// Rows loaded over an edit that hasn't saved: the edit goes back on top.
			const covered = [...unsaved.values()].filter((e) => rowOf(e.row) && !shows(e))
			if (covered.length) quietly(() => source.write(covered, 'Edit'))
			return
		}
		const edits: Edit[] = []
		for (const c of change.changes ?? []) {
			if (c.kind !== 'update') continue
			const r = rowOf(c.row)
			if (!r) continue
			for (const field of c.fields) {
				edits.push(Object.hasOwn(r.values, field) ? { row: c.row, field, value: $state.snapshot(r.values[field]) as Value } : { row: c.row, field, revert: true })
			}
		}
		if (!edits.length) return
		for (const e of edits) unsaved.set(cellKey(e.row, e.field), e)
		const settle = () => {
			for (const e of edits) if (unsaved.get(cellKey(e.row, e.field)) === e) unsaved.delete(cellKey(e.row, e.field))
		}
		const name = (id: string) => source.fields.find((f) => f.id === id)?.name ?? id
		void sync.run({
			label: edits.length === 1 ? name(edits[0].field) : `${edits.length} values`,
			keys: edits.map((e) => cellKey(e.row, e.field)),
			save: async () => {
				await save(edits)
				for (const e of edits) {
					const was = saved.get(e.row) ?? {}
					if (e.revert) delete was[e.field]
					else was[e.field] = e.value
					saved.set(e.row, was)
				}
				settle()
			},
			revert: () => {
				// Back to what's saved now, where this edit is still what's shown.
				const before = edits.filter(shows).map(({ row, field }): Edit => {
					const was = saved.get(row)
					return was && Object.hasOwn(was, field) ? { row, field, value: was[field] } : { row, field, revert: true }
				})
				quietly(() => source.write(before, 'Revert'))
				settle()
			},
		})
	})

	return {
		source: source as S & { readonly sync: CellSync },
		stop: () => {
			stop()
			source[GIVEN].delete(given)
			delete (source as { sync?: CellSync }).sync
		},
	}
}
