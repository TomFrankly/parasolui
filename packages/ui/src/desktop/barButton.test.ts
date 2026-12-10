// BarButton's tooltip: its label once the label is cut or hidden, and with `keys` the shortcut as
// key caps after the label, labelled or not.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import BarButton from './BarButton.svelte'
import { shellTipOf } from './shellTooltip.svelte'

beforeAll(() => {
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		},
	)
})
afterEach(cleanup)

describe('BarButton tooltip', () => {
	it('has none while its whole label shows, and no keys', () => {
		render(BarButton, { icon: 'lucide:reply', label: 'Reply' })
		expect(shellTipOf(screen.getByRole('button', { name: 'Reply' }))).toBeUndefined()
	})
	it('shows its keys as key caps after the label, while the label shows', () => {
		render(BarButton, { icon: 'lucide:reply', label: 'Reply', keys: 'R' })
		expect(shellTipOf(screen.getByRole('button', { name: 'Reply' }))).toEqual({ text: 'Reply', keys: 'R' })
	})
	it('and once it is icon-only', () => {
		render(BarButton, { icon: 'lucide:reply', label: 'Reply', labels: 'hide', keys: ['⌘', 'R'] })
		const button = screen.getByRole('button', { name: 'Reply' })
		expect(button.textContent?.trim()).toBe('')
		expect(shellTipOf(button)).toEqual({ text: 'Reply', keys: ['⌘', 'R'] })
	})
})
