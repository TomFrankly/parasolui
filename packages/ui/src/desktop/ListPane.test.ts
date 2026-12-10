// ListPane's `onopen` says how the row was opened.
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/svelte'
import Fixture from './ListPaneTriageFixture.test.svelte'

describe('ListPane onopen', () => {
	it("passes 'key' for ↵ and 'click' for a click", async () => {
		const onopen = vi.fn()
		render(Fixture, { onopen })
		await fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Enter' })
		expect(onopen).toHaveBeenLastCalledWith('b', 'key')
		await fireEvent.click(screen.getByText('c'))
		expect(onopen).toHaveBeenLastCalledWith('c', 'click')
		expect(onopen).toHaveBeenCalledTimes(2)
	})
})
