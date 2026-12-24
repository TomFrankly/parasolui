// A dialog opened from another one can be used the first time it opens, wherever in the page it's drawn: the one it's
// opened from makes the page inert, all but the places other dialogs will be drawn in (modalRoom).
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import { afterEach, expect, it } from 'vitest'
import Fixture from './DialogFromDialogFixture.test.svelte'

afterEach(cleanup)
const settle = async () => {
	for (let i = 0; i < 4; i++) {
		await tick()
		flushSync()
		await new Promise((r) => setTimeout(r, 5))
	}
}

it.each([
	['in a layer of its own', {}],
	['where it’s written', { portal: { disabled: true } }],
	['inside a frame', { inside: true }],
])('is live on its first opening: %s', async (_, props) => {
	render(Fixture, { props })
	await settle()
	await fireEvent.click(screen.getByTestId('open'))
	await settle()
	expect(screen.getByTestId('words').closest('[inert]')).not.toBeNull()
	await fireEvent.click(screen.getByTestId('next'))
	await settle()
	expect(screen.getByTestId('second').closest('[inert]')).toBeNull()
	expect(screen.getByTestId('second').closest('[aria-hidden=true]')).toBeNull()
	expect(document.querySelectorAll('[data-slot=dialog-card-box]')).toHaveLength(2)
})
