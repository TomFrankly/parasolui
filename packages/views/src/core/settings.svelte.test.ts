// A property's settings are written out once and kept (core/settings) while none of them changes.
import { describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { MemorySource } from '../sources/memory.svelte'
import { settingsKey } from './columns'
import { heard, plainField, settingsCopies } from './settings.svelte'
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

	it('isn’t kept for a getter, whose answer can change', () => {
		let word = 'one'
		const s = make({ get label() { return word } })
		s.cell('r', 'kind')
		expect(settingsKey(s.fields[1])).toContain('one')
		word = 'two'
		expect(settingsKey(s.fields[1])).toContain('two')
	})

	it('takes an object $state leaves as it is for one that can change', () => {
		const bare = Object.assign(Object.create(null) as object, { rate: 1 })
		const s = make({ bare })
		s.cell('r', 'kind')
		expect(settingsKey(s.fields[1])).toContain('"rate":1')
		Object.assign(bare, { rate: 2 })
		expect(settingsKey(s.fields[1])).toContain('"rate":2')
	})
})

describe('settingsCopies', () => {
	it('is one list while no property changes, and copies only the one that did', () => {
		const s = make()
		s.cell('r', 'kind')
		const was = settingsCopies(s.fields)
		s.write([{ row: 'r', field: 'name', value: 'A' }])
		expect(settingsCopies(s.fields)).toBe(was)
		s.fields[1].options![0].label = 'Ay'
		const now = settingsCopies(s.fields)
		expect(now).toEqual($state.snapshot(s.fields))
		expect(now[0]).toBe(was[0])
		expect(was[1].options![0].label).toBe('A')
		s.fields.push({ id: 'n', name: 'N', type: 'number' })
		s.cell('r', 'n')
		expect(settingsCopies(s.fields)).toEqual($state.snapshot(s.fields))
	})
})

describe('plainField', () => {
	it('is what the property says now, with no signals, but for a kind or a relation', () => {
		const s = make()
		s.cell('r', 'kind')
		const f = s.fields[1]
		expect(plainField(f)).not.toBe(f)
		f.options![1].label = 'Bee'
		expect(plainField(f)).toEqual($state.snapshot(f))
		expect(settingsKey(plainField(f))).toBe(settingsKey(f))
		s.fields.push({ id: 'm', name: 'M', type: 'number', kind: 'money' }, { id: 't', name: 'T', type: 'ref' })
		s.cell('r', 'm')
		for (const g of s.fields.slice(2)) expect(plainField(g)).toBe(g)
	})
})

describe('heard', () => {
	it('listens from the first ask on, so a value nothing else reads is marked by a change', async () => {
		let made = 0
		let word = $state('one')
		const value = $derived.by(() => (made++, word))
		const ask = heard(() => value)
		expect(ask()).toBe('one')
		await Promise.resolve()
		flushSync()
		made = 0
		word = 'two'
		flushSync()
		expect(made).toBe(1)
		expect(ask()).toBe('two')
		expect(made).toBe(1)
	})
})

describe('properties in Svelte state that several sources share', () => {
	setFlagsFromString('--expose-gc')
	const gc = runInNewContext('gc') as () => void
	it('do not keep a source that was dropped', { timeout: 30_000 }, async () => {
		const fields = $state<Field[]>([{ id: 'name', name: 'Name', type: 'text', primary: true }, { id: 'at', name: 'At', type: 'date', auto: 'edited' }])
		const stays = new MemorySource(fields, [{ id: 'r', values: { name: 'Stays' } }])
		const dropped = () => {
			const s = new MemorySource(fields, [{ id: 'r', values: { name: 'Goes' } }])
			s.cell('r', 'name')
			s.write([{ row: 'r', field: 'name', value: 'Gone' }])
			s.cell('r', 'at')
			return new WeakRef(s)
		}
		stays.write([{ row: 'r', field: 'name', value: 'Still' }])
		const refs = Array.from({ length: 5 }, dropped)
		for (let i = 0; i < 10; i++) {
			await new Promise((r) => setTimeout(r, 10))
			gc()
			await new Promise((r) => setTimeout(r, 10))
			if (refs.every((r) => !r.deref())) break
		}
		expect(refs.filter((r) => r.deref())).toHaveLength(0)
		fields[0].name = 'Title'
		expect(stays.cell('r', 'name').value).toBe('Still')
	})
})
