// `onedit`: what changed in the source, for an app that doesn't want the whole text at every letter.
// An app that keeps a copy and puts each edit in has the editor's text at every step.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/svelte'
import { redo, undo } from '@codemirror/commands'
import { Text } from '@codemirror/state'
import MarkdownSource from './MarkdownSource.svelte'
import { createSourceView } from './source-view'
import type { MarkdownSourceEdit, MarkdownSourceHandle } from './types'
import { Rng } from '../testing/arbitrary'

const empty = (): DOMRectList => Object.assign([] as DOMRect[], { item: (): DOMRect | null => null }) as unknown as DOMRectList
Range.prototype.getClientRects ??= empty
Range.prototype.getBoundingClientRect ??= () => new DOMRect()

afterEach(() => cleanup())

const apply = (text: string, edits: MarkdownSourceEdit[]) => edits.reduceRight((t, e) => t.slice(0, e.from) + e.insert + t.slice(e.to), text)

describe.each([
	['\n', false],
	['\r\n', false],
	['\n', true],
	['\r\n', true],
])('lines ending in %j, shared %s', (eol, shared) => {
	it('the edits put into a copy give the text after every change', () => {
		const seen = { edits: 0, several: 0, joined: 0 }
		for (let seed = 1; seed <= 60; seed++) {
			const rng = new Rng(seed)
			let copy = rng.pick(['', 'One', 'One\nTwo\n', 'One\n\nTwo 🙂\n\nThree\nFour\nFive\n']).replaceAll('\n', eol)
			let given = copy
			const onedit = (edits: MarkdownSourceEdit[], text: () => string) => {
				seen.edits++
				if (edits.length > 1) seen.several++
				copy = apply(copy, edits)
				expect(text()).toBe(copy)
			}
			const e = createSourceView(document.createElement('div'), { value: copy, label: 'Source', shared, onedit })
			for (let step = 0; step < 40; step++) {
				const length = e.view.state.doc.length
				const at = rng.int(length + 1)
				const insert = rng.pick(['a', ' b', '\n', 'é🙂', 'x\ny\n', ''])
				const kind = rng.int(10)
				if (kind < 5) e.view.dispatch({ changes: { from: at, to: Math.min(length, at + rng.int(4)), insert } })
				else if (kind < 6) e.view.dispatch({ changes: [{ from: at, insert }, { from: at + rng.int(length - at + 1), insert: 'z\n' }] })
				else if (kind < 7) undo(e.view)
				else if (kind < 8) redo(e.view)
				else {
					// Another version from elsewhere, of the text as it is or as the app last gave it: words
					// typed since stay, as an edit of that version, or it takes their place.
					const its = rng.pick([copy, given, given, copy.slice(copy.indexOf(eol) + eol.length)])
					const place = its.indexOf(eol, rng.int(its.length + 1))
					copy = place < 0 ? `${its} theirs ${step}` : `${its.slice(0, place)} theirs ${step}${its.slice(place)}`
					given = copy
					const edits = seen.edits
					e.setText(copy)
					if (seen.edits > edits) seen.joined++
				}
				expect(copy).toBe(e.handle.text)
			}
			e.destroy()
		}
		expect(seen.edits).toBeGreaterThan(500)
		expect(seen.several).toBeGreaterThan(20)
		expect(seen.joined).toBeGreaterThan(20)
	})
})

it('words not saved yet, joined with a new value, come as an edit of that value', () => {
	const onedit = vi.fn()
	const e = createSourceView(document.createElement('div'), { value: 'One\r\nTwo\r\nThree\r\nFour\r\n', label: 'Source', onedit })
	e.view.dispatch({ changes: { from: e.view.state.doc.length, insert: 'mine' } })
	expect(onedit).toHaveBeenLastCalledWith([{ from: 23, to: 23, insert: 'mine' }], expect.any(Function))
	e.setText('One there\r\nTwo\r\nThree\r\nFour\r\n')
	expect(onedit).toHaveBeenLastCalledWith([{ from: 29, to: 29, insert: 'mine' }], expect.any(Function))
	expect(e.handle.text).toBe('One there\r\nTwo\r\nThree\r\nFour\r\nmine')
})

it('no text is made until the app asks, and it can ask after the editor is gone', async () => {
	let handle: MarkdownSourceHandle | undefined
	let text = () => ''
	const r = render(MarkdownSource, { props: { value: 'One', label: 'Source', onedit: (_: MarkdownSourceEdit[], now: () => string) => (text = now), onready: (h: MarkdownSourceHandle) => (handle = h) } })
	await waitFor(() => expect(handle).toBeDefined())
	const made = vi.spyOn(Text.prototype, 'toString')
	// An edit's own words are made into text; the file isn't.
	for (const c of ' two') handle!.view.dispatch({ changes: { from: handle!.view.state.doc.length, insert: c } })
	expect(made.mock.results.map((m) => m.value)).toEqual([' ', 't', 'w', 'o'])
	made.mockRestore()
	r.unmount()
	expect(text()).toBe('One two')
})
