// CodeMirror can't load (offline, a deploy replaced its chunk): the source is a plain text field, still editable.
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/svelte'
import MarkdownSource from './MarkdownSource.svelte'

vi.mock('./source-view', () => {
	throw new Error('offline')
})
afterEach(() => cleanup())

it('hands each change back as the whole text and as what changed', async () => {
	const onchange = vi.fn()
	const onedit = vi.fn()
	const r = render(MarkdownSource, { props: { value: 'One two', label: 'Source', onchange, onedit } })
	const field = await waitFor(() => {
		const el = r.getByLabelText('Source')
		expect(el.tagName).toBe('TEXTAREA')
		return el as HTMLTextAreaElement
	})
	for (const [value, edit] of [
		['One and two', { from: 4, to: 4, insert: 'and ' }],
		['One two', { from: 4, to: 8, insert: '' }],
	] as const) {
		await fireEvent(field, new InputEvent('beforeinput', { bubbles: true }))
		field.value = value
		await fireEvent.input(field)
		expect(onchange).toHaveBeenLastCalledWith(value)
		expect(onedit).toHaveBeenLastCalledWith([edit], expect.any(Function))
		expect(onedit.mock.lastCall![1]()).toBe(value)
	}
})
