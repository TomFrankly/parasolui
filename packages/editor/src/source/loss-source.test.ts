// Text a person can lose in the source editor: words typed while the app's copy of an earlier
// change comes back, a file's Windows line endings, and what's typed before CodeMirror is in.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, cleanup, waitFor } from '@testing-library/svelte'
import { undo } from '@codemirror/commands'
import { Text } from '@codemirror/state'
import { flushSync } from 'svelte'
import MarkdownSource from './MarkdownSource.svelte'
import { createSourceView } from './source-view'
import { Rng } from '../testing/arbitrary'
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

it('merges a change made elsewhere with words not saved yet, and hands both to the app', async () => {
	const e = await open({ value: 'One\nTwo\nThree\nFour\n' })
	e.type('mine')
	await e.rerender({ value: 'One there\nTwo\nThree\nFour\n' })
	flushSync()
	expect(e.handle.text).toBe('One there\nTwo\nThree\nFour\nmine')
	expect(e.onchange).toHaveBeenLastCalledWith('One there\nTwo\nThree\nFour\nmine')
	undo(e.handle.view)
	expect(e.handle.text).toBe('One there\nTwo\nThree\nFour\n')
})

it('brings back typed words with Undo when the same place changed elsewhere', async () => {
	const e = await open({ value: 'One\nTwo\nThree\n' })
	e.type('mine')
	await e.rerender({ value: 'One\nTwo\nThree\ntheirs' })
	flushSync()
	expect(e.handle.text).toBe('One\nTwo\nThree\ntheirs')
	undo(e.handle.view)
	expect(e.handle.text).toContain('mine')
})

it('puts nothing of one file into another', async () => {
	const e = await open({ value: 'One\n' })
	e.type('mine')
	await e.rerender({ value: 'Another file altogether\n' })
	flushSync()
	expect(e.handle.text).toBe('Another file altogether\n')
	undo(e.handle.view)
	expect(e.handle.text).toBe('Another file altogether\n')
})

it('goes back when another editor of the same text undoes', async () => {
	const e = await open({ value: 'One', shared: true })
	e.type(' two')
	await e.rerender({ value: 'One two' })
	e.type(' three')
	await e.rerender({ value: 'One two three' })
	await e.rerender({ value: 'One two' })
	flushSync()
	expect(e.handle.text).toBe('One two')
})

describe('the text is made once for each change', () => {
	/** How many times the whole document is made into text while `run` runs. */
	const made = (run: () => void) => {
		const spy = vi.spyOn(Text.prototype, 'toString')
		run()
		const n = spy.mock.calls.length
		spy.mockRestore()
		return n
	}
	it('once a letter, and not again when the app gives it back', async () => {
		const e = await open({ value: 'One\nTwo' })
		expect(made(() => e.type('!'))).toBe(1)
		const back = made(() => {
			void e.rerender({ value: e.onchange.mock.lastCall![0] })
			flushSync()
		})
		expect(back).toBe(0)
		expect(e.handle.text).toBe('One\nTwo!')
	})
	it('not at all with no onchange', async () => {
		const e = await open({ value: 'One', onchange: undefined })
		expect(made(() => e.type('!'))).toBe(0)
		expect(e.handle.text).toBe('One!')
	})
	it.each([
		['\n', false],
		['\r\n', false],
		['\n', true],
	])('a text given back (as it was, as a copy, with other line endings) changes nothing but the endings: %j, shared %s', (eol, shared) => {
		for (let seed = 1; seed <= 40; seed++) {
			const rng = new Rng(seed)
			let plain = rng.pick(['', 'One', 'One\nTwo\n', 'One\n\nTwo'])
			let ends = plain.includes('\n') ? eol : '\n'
			const text = () => plain.replaceAll('\n', ends)
			let last = text()
			const e = createSourceView(document.createElement('div'), { value: last, label: 'Source', shared, onchange: (t) => (last = t) })
			for (let step = 0; step < 30; step++) {
				const at = rng.int(plain.length + 1)
				if (rng.chance(0.6)) {
					const to = Math.min(plain.length, at + rng.int(3))
					const insert = rng.pick(['a', ' b', '\n', 'é', ''])
					if (to === at && !insert) continue
					plain = plain.slice(0, at) + insert + plain.slice(to)
					e.view.dispatch({ changes: { from: at, to, insert }, selection: { anchor: at } })
					expect(last).toBe(text())
				} else {
					if (rng.chance(0.3)) last = last.replace(/\r?\n/g, rng.pick(['\n', '\r\n']))
					ends = last.includes('\r\n') ? '\r\n' : '\n'
					const caret = e.view.state.selection.main.head
					e.setText(rng.chance(0.5) ? last : (last + ' ').slice(0, -1))
					expect(e.view.state.selection.main.head).toBe(caret)
				}
				expect(e.handle.text).toBe(text())
			}
			e.destroy()
		}
	})
})
