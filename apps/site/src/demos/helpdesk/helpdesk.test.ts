// The Help desk's Snoozed list, and the first question asked about a ticket.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/svelte'
import Assistant from './Assistant.svelte'
import { assistant } from './assist.svelte'
import { VIEWS } from './desk.svelte'

describe('Snoozed', () => {
	it('says when each comes back in place of its age, once', () => {
		const list = VIEWS.find((v) => v.name === 'Snoozed')!.list!
		expect(list.aside).toBe('snoozed')
		expect(list.asideDate).toBe('short')
		expect(VIEWS.find((v) => v.name === 'Inbox')!.list!.aside).toBe('updated')
	})
})

describe('Assistant', () => {
	afterEach(() => void vi.unstubAllGlobals())
	it('shows the first question as soon as it is asked', async () => {
		vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
		const { container, unmount } = render(Assistant, { id: 'c1', customer: 'Marcus Reid', onreply: () => {} })
		await fireEvent.click(screen.getByText('Summarize this ticket'))
		expect(container.querySelectorAll('[data-chat-turn]')).toHaveLength(1)
		unmount()
		delete assistant.chats.c1
	})
})
