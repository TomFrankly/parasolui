/** Undo that doesn't work out: one that fails after a moment, and ⌘Z once a deletion's Undo toast has gone. */
import { flushSync, mount, unmount } from 'svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createToaster, Toaster } from './components/toast'
import { CommandStack } from './command-stack.svelte'
import { installUndoRouter, registerUndo, resetUndoRouter } from './undo-router'

beforeEach(() => resetUndoRouter())
afterEach(() => vi.useRealTimers())

describe('an undo that fails', () => {
	it('thrown at once: it can be tried again', () => {
		const stack = new CommandStack()
		stack.push({ label: 'Deleted a note', undo: () => { throw new Error('Offline') } })
		expect(() => stack.undo()).toThrow()
		expect(stack.canUndo).toBe(true)
	})

	it('later, from a server: it can be tried again, and doesn’t say it was undone', async () => {
		const said: string[] = []
		const stack = new CommandStack({ toaster: { show: (t) => (said.push(t.title), '') } })
		// A caller can pass an async function: `() => void` takes it.
		const failing = Promise.reject(new Error('Offline'))
		failing.catch(() => {})
		stack.push({ label: 'Deleted a note', undo: () => failing })
		stack.undo()
		await new Promise((done) => setTimeout(done))
		expect({ canUndo: stack.canUndo, said: said.at(-1) }).toEqual({ canUndo: true, said: 'Deleted a note' })
	})
})

it('⌘Z just after a deletion’s Undo toast closed leaves earlier work elsewhere alone', () => {
	vi.useFakeTimers()
	const off = installUndoRouter(window, { mac: true })
	const page = { words: 'Written an hour ago' }
	const editor = registerUndo({ canUndo: () => true, canRedo: () => false, undo: () => void (page.words = ''), redo: () => {} })
	editor.used()
	const toaster = createToaster()
	const part = mount(Toaster, { target: document.body, props: { toaster, undoKey: true } })
	toaster.success('Note deleted', { action: { label: 'Undo', onClick: () => {}, undo: true } })
	flushSync()
	vi.advanceTimersByTime(9000)
	flushSync()
	document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', metaKey: true, bubbles: true, cancelable: true }))
	expect(page.words).toBe('Written an hour ago')
	off()
	unmount(part)
})
