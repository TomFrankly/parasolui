// `change`, what PageEditor says changed at each save: an app that keeps only that has the whole page,
// whatever happens in between.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, mount, unmount } from 'svelte'
import type { Node } from 'prosemirror-model'
import { docJSON } from '../model/read'
import type { PageChange } from '../model/page-change'
import { readPage } from '../presets/page'
import { randomEdit, randomPage, Rng } from '../testing/arbitrary'
import PageEditor from './PageEditor.svelte'
import type { PageEditorHandle } from './history.svelte'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
	vi.useRealTimers()
})

type Page = { type: string; attrs?: unknown; content: unknown[] } | null
const p = (text: string, id: string) => ({ type: 'paragraph', attrs: { id }, content: [{ type: 'text', text }] })
const page = (...texts: string[]): Page => ({ type: 'doc', content: texts.map((text, i) => p(text, `id${i}`)) })
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

/** An app that keeps a page by what changed: `kept` is its copy, `whole` how often it had to take the page whole. */
function open(doc: unknown, props: Record<string, unknown> = {}) {
	let handle: PageEditorHandle | undefined
	const app = {
		kept: copy(doc) as Page,
		last: undefined as unknown,
		calls: [] as (PageChange | undefined)[],
		take(next: unknown, change?: PageChange) {
			app.calls.push(change)
			app.last = next
			const json = (next && (props.output === 'node' ? docJSON(next as Node) : next)) as Page
			if (change) {
				const blocks = change.blocks.map((b) => (props.output === 'node' ? docJSON(b as Node) : b))
				const content = [...(app.kept?.content ?? [])]
				content.splice(change.from, change.to - change.from, ...blocks)
				app.kept = json && { ...json, content }
			} else app.kept = json
			expect(app.kept).toEqual(json)
			app.kept = copy(app.kept)
		},
	}
	const r = render(PageEditor, { props: { doc, onchange: (next: unknown, _id: string, change?: PageChange) => app.take(next, change), onready: (h: PageEditorHandle) => (handle = h), ...props } as never })
	flushSync()
	const view = () => handle!.view
	return {
		...r,
		app,
		view,
		type: (text: string, at = view().state.doc.content.size - 1) => view().dispatch(view().state.tr.insertText(text, at)),
		pause: () => vi.advanceTimersByTime(2000),
		give: (doc: unknown) => (r.rerender({ doc } as never), flushSync()),
	}
}

describe('PageEditor’s change', () => {
	it('is the block typed in, from the first save on', () => {
		const e = open(page('One', 'Two', 'Three'))
		e.type('!', 1 + 3)
		e.pause()
		expect(e.app.calls).toEqual([{ from: 0, to: 1, blocks: [p('One!', 'id0')] }])
		e.type('?')
		e.pause()
		expect(e.app.calls[1]).toEqual({ from: 2, to: 3, blocks: [p('Three?', 'id2')] })
	})
	it('isn’t there when the page opened isn’t block for block the saved one (its blocks had no ids), and is from then on', () => {
		const e = open({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'One' }] }, { type: 'paragraph' }] })
		e.type('!')
		e.pause()
		e.type('?')
		e.pause()
		expect(e.app.calls.map((c) => c && [c.from, c.to, c.blocks.length])).toEqual([undefined, [1, 2, 1]])
	})
	it('covers a page that starts empty or is emptied', () => {
		const e = open(null)
		e.type('Hi', 1)
		e.pause()
		expect(e.app.calls[0]).toMatchObject({ from: 0, to: 0, blocks: [{ type: 'paragraph' }] })
		const { state } = e.view()
		e.view().dispatch(state.tr.delete(1, 3))
		e.pause()
		expect(e.app.last).toBeNull()
		expect(e.app.calls[1]).toEqual({ from: 0, to: 1, blocks: [] })
		e.type('Again', 1)
		e.pause()
		expect(e.app.calls[2]).toMatchObject({ from: 0, to: 0, blocks: [{ type: 'paragraph' }] })
	})
	it('isn’t there after a save that threw, which the app may have half done', () => {
		let down = true
		const e = open(page('One', 'Two'))
		void e.rerender({ onchange: (doc: unknown, _id: string, change?: PageChange) => { if (down) throw new Error('down'); e.app.take(doc, change) } } as never)
		flushSync()
		e.type('!')
		expect(() => e.pause()).toThrow('down')
		down = false
		vi.advanceTimersByTime(10_000)
		e.type('?')
		e.pause()
		expect(e.app.calls.map((c) => c && [c.from, c.to])).toEqual([undefined, [1, 2]])
	})
	it('isn’t there after another page came in, but its own save coming back, as it was or as a copy, changes nothing', async () => {
		const e = open(page('One', 'Two', 'Three'))
		await vi.dynamicImportSettled()
		e.type('!')
		e.pause()
		e.give(e.app.last)
		e.type('a')
		e.pause()
		e.give(copy(e.app.last))
		e.type('b')
		e.pause()
		expect(e.app.calls.map((c) => !!c)).toEqual([true, true, true])
		// Changed elsewhere, and then an old save, late.
		const old = copy(e.app.last)
		e.give({ type: 'doc', content: [p('Theirs', 'id0'), ...(old as { content: unknown[] }).content.slice(1)] })
		e.type('c')
		e.pause()
		e.type('d')
		e.pause()
		e.give(old)
		e.type('e')
		e.pause()
		e.type('f')
		e.pause()
		expect(e.app.calls.slice(3).map((c) => !!c)).toEqual([false, true, false, true])
	})
	it('comes with onexit too, and the next save goes on from there', () => {
		const exits: (PageChange | undefined)[] = []
		let app: ReturnType<typeof open>['app']
		const e = open(page('One', 'Two'), { onexit: (doc: unknown, _id: string, _why: string, change?: PageChange) => (exits.push(change), app.take(doc, change)) })
		app = e.app
		e.type('!')
		window.dispatchEvent(new Event('pagehide'))
		expect(exits).toEqual([{ from: 1, to: 2, blocks: [p('Two!', 'id1')] }])
		e.type('X', 1)
		e.pause()
		expect(app.calls[1]).toMatchObject({ from: 0, to: 1 })
	})
	it.each(['json', 'node'] as const)('an app keeping only what changed has the page after any edits (%s)', async (output) => {
		let partly = 0
		let whole = 0
		for (let seed = 1; seed <= 8; seed++) {
			const rng = new Rng(seed)
			const first = docJSON(readPage(randomPage(rng, { most: 10 })).doc)
			const e = open(first, { output })
			await vi.dynamicImportSettled()
			for (let step = 0; step < 25; step++) {
				const tr = randomEdit(rng, e.view().state)
				if (tr && tr.doc.childCount) e.view().dispatch(tr)
				if (rng.chance(0.5)) e.pause()
				if (rng.chance(0.15)) window.dispatchEvent(new Event('pagehide'))
				if (rng.chance(0.2) && e.app.last) e.give(rng.chance(0.5) || output === 'node' ? e.app.last : copy(e.app.last))
				if (rng.chance(0.05)) e.give(docJSON(readPage(randomPage(rng, { most: 10 })).doc))
			}
			e.pause()
			partly += e.app.calls.filter(Boolean).length
			whole += e.app.calls.filter((c) => !c).length
			cleanup()
		}
		expect(partly).toBeGreaterThan(whole * 3)
	})
})

describe('a page the app took away or got late', () => {
	it('emptied by the app, the next save has every block, the ones it had before too', async () => {
		const e = open(page('One', 'Two'))
		e.app.kept = null
		e.give(null)
		await vi.dynamicImportSettled()
		e.pause()
		const { state } = e.view()
		expect(state.doc.textContent).toBe('')
		// The old first block again, as a paste or an undo brings it.
		e.view().dispatch(state.tr.replaceWith(0, state.doc.content.size, readPage(page('One', 'New')).doc.content))
		e.pause()
		expect(e.app.kept).toEqual(page('One', 'New'))
	})

	it('a closed editor’s second try leaves another editor of the page saving all of it next, not what changed over the older one', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})
		let busy = false
		const app = { kept: page('One', 'Two', 'Three') as Page, whole: 0 }
		const onchange = (next: unknown, _id: string, change?: PageChange) => {
			if (busy) throw new Error('busy')
			if (change) {
				const content = [...app.kept!.content]
				content.splice(change.from, change.to - change.from, ...copy(change.blocks))
				app.kept = { ...app.kept!, content }
			} else {
				app.whole++
				app.kept = copy(next) as Page
			}
		}
		const start = () => {
			let handle: PageEditorHandle | undefined
			const editor = mount(PageEditor, { target: document.body, props: { id: 'late', doc: copy(app.kept), onchange, onready: (h: PageEditorHandle) => (handle = h) } as never })
			flushSync()
			return { close: () => unmount(editor), type: (text: string, at: number) => handle!.view.dispatch(handle!.view.state.tr.insertText(text, at)), now: () => docJSON(handle!.view.state.doc) }
		}
		const first = start()
		first.type('A', 1)
		busy = true
		await expect(first.close()).rejects.toThrow('busy')
		busy = false
		const second = start()
		second.type('B', 1)
		vi.advanceTimersByTime(2000)
		expect(app.kept).toEqual(second.now())
		vi.advanceTimersByTime(4000)
		expect(app.kept).not.toEqual(second.now())
		app.whole = 0
		second.type('C', 1)
		vi.advanceTimersByTime(2000)
		expect(app.kept).toEqual(second.now())
		expect(app.whole).toBe(1)
		second.type('D', 1)
		vi.advanceTimersByTime(2000)
		expect(app.kept).toEqual(second.now())
		expect(app.whole).toBe(1)
		await second.close()
	})
})
