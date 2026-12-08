import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './SelectDescriptionFixture.test.svelte'

afterEach(cleanup)

describe('Select.Item description', () => {
	it('draws a second line under the label, readable on a disabled item, and none without one', async () => {
		render(Fixture)
		await tick()
		const off = screen.getByRole('option', { name: /Deepgram/ })
		const line = off.querySelector('[data-slot="select-item-description"]')
		expect(line).toHaveTextContent('Add an API key in Settings')
		expect(off).toHaveAttribute('data-disabled')
		// The row isn't dimmed as a whole; its label is.
		expect(off.className).toContain('data-disabled:opacity-100')
		expect(line?.previousElementSibling?.className).toContain('group-data-disabled/select-item:opacity-50')
		const on = screen.getByRole('option', { name: 'Hosted' })
		expect(on.querySelector('[data-slot="select-item-description"]')).toBeNull()
	})
})
