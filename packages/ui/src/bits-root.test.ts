// Whether the popup a content is in is open, as the Bits UI root around it says.
import { cleanup, render } from '@testing-library/svelte'
import { afterEach, expect, it, vi } from 'vitest'
import Fixture from './RootOpenFixture.test.svelte'

afterEach(cleanup)
const root = (open?: boolean) => [Symbol('Popover.Root'), { opts: open === undefined ? {} : { open: { current: open } } }] as const

it.each([
	['its root is closed', [root(false)], false],
	['its root is open', [root(true)], true],
	['there is no root', [], true],
	['its root says nothing of it', [root()], true],
	// A copy of Bits UI beside the kit's: which of the two roots it's in can't be told.
	['there are roots of two copies of Bits UI', [root(false), root(false)], true],
])('%s', (_, roots, open) => {
	const told = vi.fn()
	render(Fixture, { props: { told }, context: new Map(roots) })
	expect(told).toHaveBeenLastCalledWith(open)
})
