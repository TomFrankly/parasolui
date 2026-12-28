// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import { afterEach, expect, it } from 'vitest'
import NotePage from './NotePage.svelte'
import type { Note } from './store.svelte'

afterEach(cleanup)

it('a heading zoomed into is the title, with its level before it; the whole note has its own title', async () => {
	const heading = (level: number, text: string) => ({ type: 'heading', attrs: { level }, content: [{ type: 'text', text }] })
	const note = { id: 'n1', title: 'Trip', doc: { type: 'doc', content: [heading(2, 'Packing'), { type: 'paragraph', content: [{ type: 'text', text: 'Socks' }] }] } } as unknown as Note
	const props = { note, bar: createRawSnippet(() => ({ render: () => '<span></span>' })), section: [{ level: 2, text: 'Packing' }], onsection: () => {}, onready: () => {} }
	const { rerender } = render(NotePage, { props })
	const title = () => document.querySelector<HTMLTextAreaElement>('textarea')!.value
	expect(title()).toBe('Packing')
	expect(screen.getByTestId('page-title-badge').textContent).toBe('H2')
	await rerender({ ...props, section: [] })
	expect(title()).toBe('Trip')
	expect(screen.queryByTestId('page-title-badge')).toBeNull()
})
