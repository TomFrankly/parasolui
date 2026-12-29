// A title too long for its header shows whole in the kit's tooltip; one that fits shows none.
import { afterEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/svelte'
import PageHeader from './PageHeader.svelte'
import { hideShellTooltip, shellTooltipState } from './shellTooltip.svelte'

afterEach(() => vi.useRealTimers())

it.each([
	[600, 'A very long subject'],
	[100, undefined],
])('a title %ipx wide in a 200px room: the tooltip is %s', async (wide, tip) => {
	vi.useFakeTimers()
	render(PageHeader, { title: 'A very long subject' })
	const title = screen.getByRole('heading')
	Object.defineProperties(title, { scrollWidth: { value: wide }, clientWidth: { value: 200 } })
	await fireEvent.mouseEnter(title)
	await fireEvent.mouseMove(title)
	await vi.advanceTimersByTimeAsync(1500)
	expect(shellTooltipState.current?.tip.text).toBe(tip)
	hideShellTooltip()
})
