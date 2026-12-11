// ChatComposer files: pasted, dropped and picked files go to `onfiles`; the plus button opens the
// picker; `hasAttachments` lets Send go with no text.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import ChatComposer from './ChatComposer.svelte'

afterEach(cleanup)

const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'shot.png', { type: 'image/png' })
const transfer = (files: File[]) => ({ files, types: ['Files'], getData: () => '', dropEffect: 'none' })

describe('ChatComposer files', () => {
	it('takes no files and has no plus button without onfiles', () => {
		const { container } = render(ChatComposer, { onsubmit: () => {} })
		expect(container.querySelector('[data-chat-attach]')).toBeNull()
	})

	it('hands pasted files to onfiles instead of the text', async () => {
		const onfiles = vi.fn()
		const { container } = render(ChatComposer, { onsubmit: () => {}, onfiles })
		const field = container.querySelector('textarea')!
		const file = png()
		await fireEvent.paste(field, { clipboardData: transfer([file]) })
		expect(onfiles).toHaveBeenCalledWith([file])
	})

	it('hands dropped files to onfiles and lights the field while they are dragged over', async () => {
		const onfiles = vi.fn()
		const { container } = render(ChatComposer, { onsubmit: () => {}, onfiles })
		const root = container.querySelector<HTMLElement>('[data-chat-composer]')!
		const field = container.querySelector<HTMLElement>('.chat-field')!
		const file = png()
		await fireEvent.dragEnter(root, { dataTransfer: transfer([file]) })
		expect(field.dataset.dropping).toBe('true')
		await fireEvent.drop(root, { dataTransfer: transfer([file]) })
		expect(field.dataset.dropping).toBeUndefined()
		expect(onfiles).toHaveBeenCalledWith([file])
	})

	it('puts the plus button first in the tools line, opening a picker with the accept list', () => {
		const { container } = render(ChatComposer, { onsubmit: () => {}, onfiles: () => {}, accept: 'image/*' })
		const tools = container.querySelector('[data-chat-tools]')!
		expect(tools.firstElementChild?.hasAttribute('data-chat-attach')).toBe(true)
		const input = container.querySelector<HTMLInputElement>('[data-chat-file-input]')!
		expect(input.accept).toBe('image/*')
		const click = vi.spyOn(input, 'click').mockImplementation(() => {})
		;(tools.firstElementChild as HTMLButtonElement).click()
		expect(click).toHaveBeenCalled()
	})

	it('sends with no text when files are attached', async () => {
		const onsubmit = vi.fn()
		const { container, rerender } = render(ChatComposer, { onsubmit, onfiles: () => {} })
		const send = container.querySelector<HTMLButtonElement>('[data-chat-send]')!
		expect(send.disabled).toBe(true)
		await rerender({ onsubmit, onfiles: () => {}, hasAttachments: true })
		expect(send.disabled).toBe(false)
		send.click()
		expect(onsubmit).toHaveBeenCalledWith('')
	})
})

describe('ChatComposer Send and Stop', () => {
	const pill = /rounded-\(--parasol-action-radius\)|rounded-full/
	it('draws Send as a primary button with the rounded rectangle, not a gray circle', () => {
		const { container } = render(ChatComposer, { onsubmit: () => {} })
		const send = container.querySelector<HTMLButtonElement>('[data-chat-send]')!
		expect(send.getAttribute('aria-label')).toBe('Send')
		expect(send.dataset.variant).toBe('default')
		expect(send.className).toContain('bg-primary')
		expect(send.className).not.toMatch(pill)
		expect(send.className).toContain('rounded-[min(var(--radius-md),12px)]')
	})

	it('draws Stop with the same fill and shape as Send', () => {
		const { container } = render(ChatComposer, { onsubmit: () => {}, running: true, onstop: () => {} })
		const stop = container.querySelector<HTMLButtonElement>('[data-chat-stop]')!
		expect(stop.getAttribute('aria-label')).toBe('Stop')
		expect(stop.dataset.variant).toBe('default')
		expect(stop.dataset.size).toBe('icon-sm')
		expect(stop.className).not.toMatch(pill)
		expect(stop.className).toContain('rounded-[min(var(--radius-md),12px)]')
	})
})
