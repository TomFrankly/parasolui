// ChatPane: `edges` gives the turns a page's room at the sides (default) or a list pane's.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { createRawSnippet, tick } from 'svelte'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ChatPane from './ChatPane.svelte'

afterEach(cleanup)

const source = readFileSync(resolve(__dirname, 'ChatPane.svelte'), 'utf8')
const pane = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-chat-pane]')!

describe('ChatPane edges', () => {
	it('are the page’s unless asked', () => {
		const { container } = render(ChatPane, {})
		expect(pane(container).dataset.edges).toBe('page')
	})

	it('are a list’s when asked: the turns and the composer share them, the scrollbar’s room at the end only', () => {
		const { container } = render(ChatPane, { edges: 'list' })
		expect(pane(container).dataset.edges).toBe('list')
		expect(source).toMatch(/\[data-edges='list'\] \{\s*--chat-pad: calc\(var\(--parasol-gutter\) - var\(--parasol-space-2\)\);/)
		expect(source).toMatch(/\[data-edges='list'\] \.chat-composer-row \{\s*padding-inline: var\(--chat-pad\) var\(--chat-pad-end\)/)
		expect(source).not.toContain('both-edges')
	})
})

describe('ChatPane log foot', () => {
	it('clears the composer and the fade above it, so the last turn scrolls fully into view', () => {
		expect(source).toMatch(/\.chat-log \{[^}]*padding: [^;]*calc\(var\(--chat-covered\) \+ var\(--chat-fade\)\);/)
		expect(source).toMatch(/inset: calc\(-1 \* var\(--chat-fade\)\) 0 0;/)
	})
})

describe('ChatPane follow="end"', () => {
	/** jsdom has no layout: give the log a fixed size and content height. */
	function sized(log: HTMLElement, height: number, content: number) {
		Object.defineProperty(log, 'clientHeight', { configurable: true, get: () => height })
		Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => content })
		let top = 0
		Object.defineProperty(log, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => (top = Math.max(0, Math.min(v, content - height))) })
	}

	it('lets a reader at the end scroll up a little without pulling them back down', async () => {
		const { container } = render(ChatPane, { follow: 'end' })
		await tick()
		const log = container.querySelector<HTMLElement>('[data-chat-log]')!
		sized(log, 600, 1400)
		log.scrollTop = 800
		log.dispatchEvent(new Event('scroll'))
		log.scrollTop = 794 // a trackpad's first small step up, still within the end's 24px
		log.dispatchEvent(new Event('scroll'))
		expect(log.scrollTop).toBe(794)
		log.scrollTop = 788
		log.dispatchEvent(new Event('scroll'))
		expect(log.scrollTop).toBe(788)
	})
})

describe('ChatPane update', () => {
	async function measured(html: string) {
		const { container, component } = render(ChatPane, { children: createRawSnippet(() => ({ render: () => html })) })
		await tick()
		const read: string[] = []
		const spy = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
			read.push(this.dataset.chatTurn ?? '')
			return 0
		})
		const list = vi.spyOn(container.querySelector('[data-chat-log]')!, 'querySelectorAll')
		component.update()
		spy.mockRestore()
		return { read, lists: list.mock.calls.length }
	}

	it('measures the newest turn, without listing every turn', async () => {
		const turns = Array.from({ length: 50 }, (_, i) => `<div data-chat-turn="${i}"><p>${i}</p></div>`).join('')
		// createRawSnippet draws one element, so the turns sit in a wrapper: still the newest.
		expect(await measured(`<div>${turns}</div>`)).toEqual({ read: ['49'], lists: 0 })
		expect(await measured('<div data-chat-turn="only"></div>')).toEqual({ read: ['only'], lists: 0 })
		expect(await measured('<div data-chat-turn="outer"><i data-chat-turn="inner"></i></div>')).toEqual({ read: ['inner'], lists: 0 })
	})
})
