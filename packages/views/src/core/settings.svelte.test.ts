// A property's settings are written out once and kept (core/settings) while none of them changes.
import { describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { MemorySource } from '../sources/memory.svelte'
import { settingsKey } from './columns'
import type { Field } from './model'

const make = (more: object = {}) =>
	new MemorySource([{ id: 'name', name: 'Name', type: 'text', primary: true }, Object.defineProperties({ id: 'kind', name: 'Kind', type: 'choice', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] }, Object.getOwnPropertyDescriptors(more)) as Field], [{ id: 'r', values: {} }], { raw: true })

describe('settingsKey', () => {
	it('says what the property holds after every kind of change to it', () => {
		const s = make()
		s.cell('r', 'kind')
		const f = s.fields[1]
		const changes: (() => void)[] = [
			() => (f.name = 'Sort'),
			() => (f.options![1].label = 'Bee'),
			() => void f.options!.push({ id: 'c', label: 'C' }),
			() => (f.options![2].hue = 'blue'),
			() => (f.options = [...f.options!].reverse()),
			() => void (f.options!.length = 1),
			() => delete f.options,
			() => void Object.assign(f, { type: 'number', format: { decimals: 2 } }),
			() => s.updateField('kind', { name: 'Kind' }),
			() => s.undo(),
			() => (s.fields = $state.snapshot(s.fields) as Field[]),
			() => (s.fields[1].name = 'Last'),
		]
		for (const change of changes) {
			change()
			expect(settingsKey(s.fields[1])).toBe(JSON.stringify(s.fields[1]))
			expect(settingsKey(f)).toBe(JSON.stringify(f))
		}
	})

	it('writes it once for many asks, and wakes what asked when it changes', () => {
		const s = make()
		s.cell('r', 'kind')
		const f = s.fields[1]
		let seen: (string | null)[] = []
		const stop = $effect.root(() => {
			$effect(() => void seen.push(settingsKey(f)))
		})
		flushSync()
		const write = vi.spyOn(JSON, 'stringify')
		for (let i = 0; i < 5; i++) settingsKey(f)
		expect(write).not.toHaveBeenCalled()
		f.options![0].label = 'Ay'
		flushSync()
		expect(write).toHaveBeenCalledTimes(1)
		write.mockRestore()
		expect(seen).toHaveLength(2)
		expect(seen[1]).toContain('Ay')
		stop()
		// Whoever asked first has gone: it's still told of changes.
		f.options![0].label = 'Eh'
		expect(settingsKey(f)).toContain('Eh')
	})

	it('isn’t kept for settings that can change with nothing told of it', () => {
		class Money {
			currency = 'USD'
		}
		let word = 'one'
		const money = new Money()
		const s = make({ money, get label() { return word } })
		s.cell('r', 'kind')
		expect(settingsKey(s.fields[1])).toContain('USD')
		money.currency = 'EUR'
		word = 'two'
		expect(settingsKey(s.fields[1])).toBe(JSON.stringify(s.fields[1]))
		expect(settingsKey(s.fields[1])).toMatch(/EUR.*two/)
	})
})
