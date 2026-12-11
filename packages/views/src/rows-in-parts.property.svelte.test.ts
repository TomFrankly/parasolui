// Rows in parts, at random: parts of any size, edits, rows changed and taken away from outside,
// undo, between the parts, under a dozen arrangements. After every step a view over the rows in
// parts answers as a fresh source over the same rows does. The values are made to trip the
// incremental paths: names that tie under the collator (case, accents), empty values, text where a
// number or a date goes, rows in two groups.
import { describe, expect, it } from 'vitest'
import { MemorySource, type MemoryRow } from './sources/memory.svelte'
import { ViewModel } from './view-model.svelte'
import { FIELDS } from './bench/fixture'
import { addFilter, groupBy, makeView, sortBy, type ViewConfig } from './core/view'
import { runQuery } from './core/query'
import type { Value } from './core'

const field = (id: string) => FIELDS.find((f) => f.id === id)!
const TYPES = ['grass', 'fire', 'water', 'bug']

const VIEWS: [string, () => ViewConfig][] = [
	['no arrangement', () => makeView(FIELDS)],
	['sorted by a name', () => sortedBy('name', 'asc')],
	['sorted by a name, down', () => sortedBy('name', 'desc')],
	['sorted by a number holding text', () => sortedBy('s0', 'asc')],
	['sorted by a date holding text', () => sortedBy('seen', 'desc')],
	['sorted by a multi-choice, then a number', () => {
		const v = sortedBy('type', 'asc')
		sortBy(v, 's1', 'desc', true)
		return v
	}],
	['filtered', () => {
		const v = makeView(FIELDS)
		addFilter(v, field('caught')).value = true
		return v
	}],
	['searched', () => makeView(FIELDS, { search: 'mon 1' })],
	['grouped by a choice', () => grouped('gen')],
	['grouped by a multi-choice', () => grouped('type')],
	['grouped and sorted by a name', () => {
		const v = grouped('gen')
		sortBy(v, 'name', 'asc')
		return v
	}],
	['filtered, grouped and sorted by a number', () => {
		const v = grouped('type')
		addFilter(v, field('caught')).value = true
		sortBy(v, 's0', 'desc')
		return v
	}],
]
function sortedBy(id: string, dir: 'asc' | 'desc') {
	const v = makeView(FIELDS)
	sortBy(v, id, dir)
	return v
}
function grouped(id: string) {
	const v = makeView(FIELDS)
	groupBy(v, field(id))
	return v
}

/** A seeded run: the same steps every time for a seed. */
function run(seed: number, make: () => ViewConfig) {
	let s = seed * 7919 + 17
	const rnd = (m: number) => ((s = (s * 16807) % 2147483647), s % m)
	const pick = <T,>(a: readonly T[]): T => a[rnd(a.length)]
	let next = 0
	const names = ['Mon', 'mon', 'Mön', 'MON', 'Món']
	const value = (id: string): Value => {
		switch (id) {
			case 'name': return rnd(12) === 0 ? null : `${pick(names)} ${rnd(30)}`
			case 's0': return pick([null, '', 'n/a', 'twelve', rnd(50), rnd(50), rnd(50), -rnd(5), 1.5])
			case 's1': return rnd(6) === 0 ? null : rnd(20)
			case 'seen': return pick([null, 'soon', 'TBD', `2026-0${1 + rnd(9)}-1${rnd(9)}`, `2025-12-3${rnd(2)}`])
			case 'gen': return rnd(8) === 0 ? null : `g${1 + rnd(5)}`
			case 'type': return [pick(TYPES), ...(rnd(2) ? [pick(TYPES)] : [])].filter((t, j, a) => a.indexOf(t) === j)
			case 'caught': return rnd(2) === 0
			default: return null
		}
	}
	const row = (id: string): MemoryRow => ({ id, values: Object.fromEntries(['name', 's0', 's1', 'seen', 'gen', 'type', 'caught'].map((f) => [f, value(f)])) })

	// What the rows are now, in order: a fresh source over these is the answer.
	const model = new Map<string, MemoryRow['values']>()
	const parts = new MemorySource(FIELDS)
	parts.loading = true
	const view = make()
	const vm = new ViewModel(parts, view)
	const check = (step: string) => {
		const once = new MemorySource(FIELDS, [...model].map(([id, values]) => ({ id, values: structuredClone(values) })))
		const got = runQuery(parts, view)
		const want = runQuery(once, view)
		expect(got.rows, step).toEqual(want.rows)
		expect(got.groups?.map((g) => [g.key, g.rows]), step).toEqual(want.groups?.map((g) => [g.key, g.rows]))
		expect(vm.rows, step).toEqual(new ViewModel(once, view).rows)
	}
	for (let i = 0; i < 30; i++) {
		const what = rnd(10)
		const ids = [...model.keys()]
		if (what < 5 || !ids.length) {
			const part = Array.from({ length: 1 + rnd(80) }, () => row(`r${next++}`))
			parts.put(structuredClone(part))
			for (const r of part) model.set(r.id, r.values)
			check(`seed ${seed}, step ${i}: a part of ${part.length}`)
		} else if (what < 7) {
			const id = pick(ids)
			const f = pick(['name', 's0', 'seen', 'gen', 'type', 'caught'])
			const v = value(f)
			parts.write([{ row: id, field: f, value: v }])
			model.get(id)![f] = v
			check(`seed ${seed}, step ${i}: ${id}.${f} set`)
			if (rnd(2)) {
				parts.undo()
				// Undone: what the source holds is the answer.
				model.get(id)![f] = parts.cell(id, f).value ?? null
				check(`seed ${seed}, step ${i}: ${id}.${f} undone`)
			}
		} else if (what < 9) {
			const changed = Array.from({ length: 1 + rnd(4) }, () => row(pick(ids)))
			parts.put(structuredClone(changed))
			for (const r of changed) model.set(r.id, r.values)
			check(`seed ${seed}, step ${i}: ${changed.length} changed from outside`)
		} else {
			const gone = Array.from({ length: 1 + rnd(5) }, () => pick(ids))
			parts.drop(gone)
			for (const id of gone) model.delete(id)
			check(`seed ${seed}, step ${i}: ${gone.length} taken away`)
		}
	}
	parts.loading = false
	check(`seed ${seed}: the last part in`)
}

describe('rows in parts, at random', () => {
	// 40 runs a view, ten to a test.
	for (const [what, make] of VIEWS)
		for (let from = 1; from <= 40; from += 10)
			it(`answers as the same rows loaded at once would: ${what}, runs ${from} to ${from + 9}`, () => {
				for (let seed = from; seed < from + 10; seed++) run(seed, make)
			})
})
