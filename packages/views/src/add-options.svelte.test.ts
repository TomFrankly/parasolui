// `can.addOptions`: whether a name someone types or pastes that isn't an option yet becomes one, by
// itself, so an app's properties can stay fixed while people add tags to them. Left out, it follows
// `editFields`.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import { MemorySource } from './sources/memory.svelte'
import { makeView, type Abilities, type Field } from './core'
import { ViewModel } from './view-model.svelte'
import PageProperties from './page/PageProperties.svelte'

afterEach(cleanup)

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'tags', name: 'Tags', type: 'multi', options: [{ id: 'a', label: 'Draft' }] },
]
function made(can: Partial<Abilities>) {
	const source = new MemorySource(structuredClone(FIELDS), [{ id: 'r', values: { name: 'One', tags: ['a'] } }])
	source.can = { ...source.can, ...can }
	const vm = new ViewModel(source, makeView(source.fields))
	const names = () => source.fields[1].options!.map((o) => o.label)
	const value = () => (source.cell('r', 'tags').value as string[]).map((id) => source.fields[1].options!.find((o) => o.id === id)?.label)
	return { source, vm, names, value }
}
/** Types a name into the property's picker on a page and presses Enter. */
async function type({ vm, source }: ReturnType<typeof made>, name: string) {
	render(PageProperties, { vm, id: 'r', fields: [source.fields[1]] })
	await fireEvent.click(screen.getByTestId('page-prop-tags'))
	await tick()
	const field = screen.getByTestId('choice-editor').querySelector('input')!
	await fireEvent.input(field, { target: { value: name } })
	await fireEvent.keyDown(field, { key: 'Enter' })
	await tick()
}

describe('a name that isn’t an option yet', () => {
	const cases: [string, Partial<Abilities>, boolean][] = [
		['properties people change', {}, true],
		['fixed properties', { editFields: false }, false],
		['fixed properties that take new options', { editFields: false, addOptions: true }, true],
		['properties people change, with the options fixed', { addOptions: false }, false],
	]
	it.each(cases)('typed into the picker, with %s', async (_, can, adds) => {
		const t = made(can)
		await type(t, 'New')
		expect(t.names()).toEqual(adds ? ['Draft', 'New'] : ['Draft'])
		expect(t.value()).toEqual(adds ? ['Draft', 'New'] : ['Draft'])
	})
	it.each(cases)('pasted, with %s', (_, can, adds) => {
		const t = made(can)
		t.vm.sel.pick({ row: 'r', field: 'tags' })
		t.vm.paste('New')
		expect(t.value()).toEqual([adds ? 'New' : 'Draft'])
	})
	it('added to fixed properties leaves the rest of the property fixed', () => {
		const { vm, source } = made({ editFields: false, addOptions: true })
		expect(vm.canAddOption(source.fields[1])).toBe(true)
		expect(vm.canEditOptions(source.fields[1])).toBe(false)
	})
})
