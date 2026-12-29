// ListPane's `multiple`: ⇧-click, ⌘-click, ⇧ arrows, ⌘A and Esc pick several rows; one row is the selected row, as ever.
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/svelte'
import Fixture from './ListPaneMultipleFixture.test.svelte'

const said = () => screen.getByTestId('said').textContent
const row = (id: string) => screen.getByText(id, { selector: 'b' })
const on = () => screen.getAllByRole('option').filter((o) => o.getAttribute('aria-selected') === 'true').map((o) => o.querySelector('b')?.textContent).join('')
const key = (k: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(screen.getByRole('listbox'), { key: k, ...init })

describe('ListPane multiple', () => {
	it('⇧-click takes in every row from the selected one, either way, and the open row stays', async () => {
		const onopen = vi.fn()
		render(Fixture, { onopen })
		expect(screen.getByRole('listbox').getAttribute('aria-multiselectable')).toBe('true')
		await fireEvent.click(row('d'), { shiftKey: true })
		expect(said()).toBe('b|bcd')
		expect(on()).toBe('bcd')
		await fireEvent.click(row('a'), { shiftKey: true })
		expect(said()).toBe('b|ab')
		expect(onopen).not.toHaveBeenCalled()
	})

	it('⌘-click and ⌥-click add a row or take it off; with one left, that is the selected row', async () => {
		render(Fixture)
		await fireEvent.click(row('e'), { metaKey: true })
		expect(said()).toBe('b|be')
		await fireEvent.click(row('c'), { altKey: true })
		expect(said()).toBe('b|bce')
		await fireEvent.click(row('b'), { ctrlKey: true })
		await fireEvent.click(row('c'), { metaKey: true })
		expect(said()).toBe('e|')
		expect(on()).toBe('e')
	})

	it('⇧↓ and ⇧↑ grow and shrink it, ⌘A takes every row but the headings, Esc lets go', async () => {
		render(Fixture, { ids: ['#One', 'a', 'b', '#Two', 'c', 'd'] })
		await key('ArrowDown', { shiftKey: true })
		expect(said()).toBe('b|bc')
		await key('ArrowDown', { shiftKey: true })
		expect(said()).toBe('b|bcd')
		await key('ArrowUp', { shiftKey: true })
		expect(said()).toBe('b|bc')
		await key('a', { metaKey: true })
		expect(said()).toBe('b|abcd')
		await key('Escape')
		expect(said()).toBe('b|')
		expect(on()).toBe('b')
	})

	it('a plain click or arrow lets go of the rest', async () => {
		render(Fixture)
		await fireEvent.click(row('d'), { shiftKey: true })
		await key('ArrowDown')
		expect(said()).toBe('e|')
		await fireEvent.click(row('c'), { shiftKey: true })
		await fireEvent.click(row('a'))
		expect(said()).toBe('a|')
	})

	it('while several are picked, ↵ and the row actions leave the keys to the app', async () => {
		const onopen = vi.fn()
		const run = vi.fn()
		render(Fixture, { onopen, actions: () => [{ id: 'x', label: 'Archive', icon: 'lucide:x', keys: 'E', run }] })
		await fireEvent.click(row('d'), { shiftKey: true })
		await key('Enter')
		await key('e')
		expect(onopen).not.toHaveBeenCalled()
		expect(run).not.toHaveBeenCalled()
	})

	it('rows that leave the list leave the picks, and another row opened from outside lets go', async () => {
		render(Fixture)
		await fireEvent.click(row('e'), { shiftKey: true })
		await fireEvent.click(screen.getByText('Take d out'))
		expect(said()).toBe('b|bce')
		await fireEvent.click(screen.getByText('Open a'))
		expect(said()).toBe('a|')
	})

	it('off by default: a ⇧-click only selects', async () => {
		render(Fixture, { multiple: false })
		await fireEvent.click(row('d'), { shiftKey: true })
		expect(said()).toBe('d|')
		expect(screen.getByRole('listbox').hasAttribute('aria-multiselectable')).toBe(false)
	})
})
