// The item a right-click selects for its menu is let go when the menu is dismissed with nothing
// chosen, so it doesn't stay lit, stronger than the open item. A selection made by hand is kept.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { ViewModel } from '../view-model.svelte'
import { letMenuItemGo, menuItem } from './items'
import { makeView, type Field } from '../core'
import { loadAll } from '../load-all'

beforeAll(loadAll)
afterEach(cleanup)

const FIELDS: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }]
const ROWS = ['Alpha', 'Beta', 'Gamma'].map((name, i) => ({ id: `r${i}`, values: { name } }))
const source = () => new MemorySource(structuredClone(FIELDS), structuredClone(ROWS))
function model() {
	const view = $state(makeView(FIELDS, { kind: 'list' }))
	return new ViewModel(source(), view)
}
function press() {
	const e = new MouseEvent('contextmenu', { clientX: 5, clientY: 5, cancelable: true })
	document.body.dispatchEvent(e)
	return e
}

describe('the item a menu selected', () => {
	it('is let go when the menu closes with nothing chosen', () => {
		const vm = model()
		menuItem(press(), vm, 'r1')
		expect(vm.sel.rows).toEqual(['r1'])
		vm.menu = null
		letMenuItemGo(vm)
		expect(vm.sel.rows).toEqual([])
	})
	it('stays when it was selected before the menu, or the selection has changed since', () => {
		const vm = model()
		vm.sel.pickRow('r1', 'only')
		menuItem(press(), vm, 'r1')
		letMenuItemGo(vm)
		expect(vm.sel.rows).toEqual(['r1'])
		menuItem(press(), vm, 'r2')
		vm.sel.pickRow('r0', 'only')
		letMenuItemGo(vm)
		expect(vm.sel.rows).toEqual(['r0'])
	})
	it('Esc in the menu lets it go in a drawn list', async () => {
		const view = $state(makeView(FIELDS, { kind: 'list' }))
		render(ViewHost, { source: source(), view })
		const item = () => document.querySelectorAll('.dv-item')[1]
		await fireEvent.contextMenu(item())
		const menu = await screen.findByRole('menu')
		expect(item()).toHaveAttribute('aria-selected', 'true')
		await fireEvent.keyDown(menu, { key: 'Escape' })
		await waitFor(() => expect(item()).not.toHaveAttribute('aria-selected', 'true'))
	})
})
