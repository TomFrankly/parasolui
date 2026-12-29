// BulkActionBar: the count, Clear selection, and Select all only while there is more to select.
import { expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/svelte'
import BulkActionBar from './BulkActionBar.svelte'

it('says how many, clears them, and offers the rest until all are selected', async () => {
	const onclear = vi.fn()
	const onselectall = vi.fn()
	const view = render(BulkActionBar, { count: 2, all: 1200, label: 'Selected notes', onclear, onselectall })
	expect(screen.getByRole('toolbar', { name: 'Selected notes' })).toBeTruthy()
	expect(screen.getByTestId('selection-count').textContent).toBe('2 selected')
	await fireEvent.click(screen.getByRole('button', { name: 'Select all 1,200' }))
	expect(onselectall).toHaveBeenCalledOnce()
	await fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
	expect(onclear).toHaveBeenCalledOnce()
	await view.rerender({ count: 1200 })
	expect(screen.queryByTestId('selection-all')).toBeNull()
})
