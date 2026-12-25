import { flushSync } from 'svelte'
import { describe, expect, it } from 'vitest'
import type { Field } from '../core/model'
import { MemorySource, type MemoryRow } from './memory.svelte'

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
]
const row = (i: number, n = i): MemoryRow => ({ id: `r${i}`, values: { name: `Row ${i}`, n } })

describe('MemorySource row', () => {
	it('is the row `data` has, through every way rows change, and wakes for that row alone', () => {
		let seed = 21
		const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)
		for (const raw of [true, false]) {
			const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 12 }, (_, i) => row(i)), { raw })
			const ids = [...Array.from({ length: 16 }, (_, i) => `r${i}`), 'constructor']
			const drawn = new Map<string, string | undefined>()
			let ran: string[] = []
			const text = (r: MemoryRow | undefined) => r && JSON.stringify([r.id, r.values.name ?? null, r.values.n ?? null])
			const stop = $effect.root(() => {
				for (const id of ids)
					$effect(() => {
						drawn.set(id, text(s.row(id)))
						ran.push(id)
					})
			})
			flushSync()
			for (let step = 0; step < 120; step++) {
				const id = `r${rnd(16)}`
				const before = new Map(ids.map((x) => [x, text(s.data.find((r) => r.id === x))]))
				ran = []
				const kind = rnd(12)
				const all = kind === 10
				if (kind < 3) s.write([{ row: id, field: 'n', value: step }])
				else if (kind === 3) s.removeRows([id])
				else if (kind === 4) s.moveRows([id], rnd(12))
				else if (kind === 5) s.undo()
				else if (kind === 6) s.redo()
				else if (kind === 7) s.put(row(rnd(16), step))
				else if (kind === 8) s.drop(id)
				else if (kind === 9) s.refresh([...s.data.filter((r) => r.id !== id).map((r) => ({ id: r.id, values: { ...r.values } })), row(Number(id.slice(1)), step)])
				else if (all) s.load(Array.from({ length: 4 + rnd(12) }, (_, i) => row(i, rnd(3) ? i : step)))
				else s.transact('Both', () => (s.write([{ row: id, field: 'name', value: `x${step}` }]), s.addRow()))
				flushSync()
				for (const x of ids) {
					const now = s.data.find((r) => r.id === x)
					expect(s.row(x)).toBe(now)
					expect(drawn.get(x)).toBe(text(now))
					if (raw && !all && before.get(x) === text(now)) expect(ran.includes(x), `${x}, ${kind}`).toBe(false)
				}
			}
			ran = []
			s.load(Array.from({ length: 12 }, (_, i) => row(i)))
			flushSync()
			ran = []
			s.write([{ row: 'r3', field: 'n', value: -1 }])
			s.moveRows(['r3'], 0)
			flushSync()
			expect(ran).toEqual(['r3'])
			stop()
		}
	})
})
