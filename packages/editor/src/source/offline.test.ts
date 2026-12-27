// CodeMirror can't load (offline, a deploy replaced its chunk): the source is a plain text field, still editable.
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/svelte'
import MarkdownSource from './MarkdownSource.svelte'

vi.mock('./source-view', () => {
	throw new Error('offline')
})
afterEach(() => cleanup())

it('says what changed in a file with Windows line endings, from the first change on, typed or not', async () => {
	let text = 'One\r\nTwo\r\nThree\r\n'
	const onedit = vi.fn()
	const onchange = vi.fn()
	const r = render(MarkdownSource, { props: { value: text, label: 'Source', onchange, onedit } })
	const field = (await waitFor(() => r.getByLabelText('Source'))) as HTMLTextAreaElement
	// A script (a password manager, a writing tool) fills the field with no `beforeinput`.
	for (const value of ['One\nTwo\nThreeend\n', 'One\nThreeend\n', 'One\nThree\nend\n', 'One\n\n\nThree\nend']) {
		field.value = value
		await fireEvent.input(field)
		const [edits, all] = onedit.mock.lastCall!
		for (const { from, to, insert } of edits) text = text.slice(0, from) + insert + text.slice(to)
		expect(text).toBe(value.replaceAll('\n', '\r\n'))
		expect(all()).toBe(text)
		expect(onchange).toHaveBeenLastCalledWith(text)
		field.setSelectionRange(4, 4)
		await r.rerender({ value: text })
		// Given straight back, it leaves the field and its caret alone.
		expect([field.value, field.selectionStart]).toEqual([value, 4])
	}
})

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
