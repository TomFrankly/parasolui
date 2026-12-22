// Text a person can lose in the source editor: words typed while the app's copy of an earlier
// change comes back, a file's Windows line endings, and what's typed before CodeMirror is in.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, cleanup, waitFor } from '@testing-library/svelte'
import { undo } from '@codemirror/commands'
import { flushSync } from 'svelte'
import MarkdownSource from './MarkdownSource.svelte'
import type { MarkdownSourceHandle } from './types'

const empty = (): DOMRectList => Object.assign([] as DOMRect[], { item: (): DOMRect | null => null }) as unknown as DOMRectList
Range.prototype.getClientRects ??= empty
Range.prototype.getBoundingClientRect ??= () => new DOMRect()

afterEach(() => cleanup())

async function open(props: Record<string, unknown>) {
	let handle: MarkdownSourceHandle | undefined
	const onchange = vi.fn()
	const r = render(MarkdownSource, { props: { value: '', label: 'Source', onchange, onready: (h: MarkdownSourceHandle) => (handle = h), ...props } })
	await waitFor(() => expect(handle).toBeDefined())
	const type = (text: string) => handle!.view.dispatch({ changes: { from: handle!.view.state.doc.length, insert: text }, userEvent: 'input.type' })
	return { ...r, handle: handle!, onchange, type }
}

describe.each([['one editor', false], ['shared', true]])('%s', (_, shared) => {
	it('keeps words typed while an earlier change is being saved', async () => {
		const e = await open({ value: 'One', shared })
		e.type(' two')
		const saved = e.onchange.mock.lastCall![0]
		e.type(' three')
		await e.rerender({ value: saved })
		flushSync()
		expect(e.handle.text).toBe('One two three')
	})
	it('can undo what was typed here after a change from outside', async () => {
		const e = await open({ value: 'One\n', shared })
		e.type('mine')
		await e.rerender({ value: 'One there\nmine' })
		flushSync()
		undo(e.handle.view)
		expect(e.handle.text).toBe('One there\n')
	})
})

it('hands a file with Windows line endings back with them', async () => {
	const e = await open({ value: 'One\r\nTwo\r\n' })
	e.type('Three')
	expect(e.onchange).toHaveBeenLastCalledWith('One\r\nTwo\r\nThree')
})
