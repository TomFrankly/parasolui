// The other side's words, while nobody has chosen yet: a notice left unanswered, and a page that
// came in while the code that joins two versions isn't here (offline, or the app was updated).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import type { PageEditorHandle } from './history.svelte'

/** Whether the joining code can be fetched. Each test starts without it. */
const net = vi.hoisted(() => ({ on: true, forget: [] as (() => void)[] }))
vi.mock('@parasolui/ui/lazy', async (original) => {
	const real = (await original()) as typeof import('@parasolui/ui/lazy')
	const lazy: typeof real.lazy = (fetch, name, options) => {
		if (!/versions/.test(name)) return real.lazy(fetch, name, options)
		const make = () => real.lazy(() => (net.on ? fetch() : Promise.reject(new Error('offline'))), name, options)
		let now = make()
		net.forget.push(() => (now = make()))
		return new Proxy({} as ReturnType<typeof make>, { get: (_, key) => now[key as keyof typeof now] }) as never
	}
	return { ...real, lazy }
})
const { default: PageEditor } = await import('./PageEditor.svelte')

type Json = { type: string; content?: Json[]; text?: string; attrs?: Record<string, unknown> }
const p = (id: string, text: string): Json => ({ type: 'paragraph', attrs: { id }, content: [{ type: 'text', text }] })
const page = (...content: Json[]): Json => ({ type: 'doc', content })
const START = page(p('a', 'Tent'), p('z', 'End'))
const texts = (doc: unknown): string[] => ((doc as Json | null)?.content ?? []).map((b) => (b.content ?? []).map((t) => t.text).join(''))
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

beforeEach(() => {
	net.on = true
	net.forget.forEach((f) => f())
	vi.useFakeTimers()
	vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
	vi.useRealTimers()
})

function open(props: Record<string, unknown> = {}) {
	let handle: PageEditorHandle | undefined
	const onchange = vi.fn()
	const onexit = vi.fn()
	const r = render(PageEditor, { props: { doc: START, onchange, onexit, onready: (h: PageEditorHandle) => (handle = h), ...props } as never })
	flushSync()
	const v = handle!.view
	const settle = async () => {
		await vi.dynamicImportSettled()
		await vi.advanceTimersByTimeAsync(3000)
		flushSync()
	}
	return {
		...r,
		onchange,
		onexit,
		settle,
		handle: handle!,
		shown: () => texts(v.state.doc.toJSON()),
		/** Types at the end of the first block. */
		type: (text: string) => (v.dispatch(v.state.tr.insertText(text, 1 + v.state.doc.child(0).content.size)), flushSync()),
		come: async (doc: Json) => {
			await r.rerender({ doc } as never)
			flushSync()
		},
		saved: () => texts(onchange.mock.calls.at(-1)?.[0]),
		left: () => texts(onexit.mock.calls.at(-1)?.[0]),
		press: (name: string) => (screen.getByRole('button', { name }).click(), flushSync()),
		leave: () => (window.dispatchEvent(new Event('pagehide')), flushSync()),
	}
}

/** Both sides changed the first block, and the notice is up. */
async function conflicted(props: Record<string, unknown> = {}) {
	const e = open(props)
	e.type(' mine')
	await vi.dynamicImportSettled()
	await e.come(page(p('a', 'Tent theirs'), p('z', 'End')))
	await e.settle()
	return e
}
const BOTH = ['Tent mine', 'Tent theirs', 'End']
const MINE = ['Tent mine', 'End']

describe('a notice about a block changed on both sides, not answered yet', () => {
	it('shows my version, and what is saved holds both', async () => {
		const e = await conflicted()
		expect(e.shown()).toEqual(MINE)
		expect(e.saved()).toEqual(BOTH)
		screen.getByRole('button', { name: 'Keep both' })
	})
	it('the page closed: both are saved', async () => {
		const e = await conflicted()
		e.type('!')
		e.unmount()
		expect(e.saved()).toEqual(['Tent mine!', 'Tent theirs', 'End'])
	})
	it('the tab closed: both are handed over', async () => {
		const e = await conflicted()
		e.type('!')
		e.leave()
		expect(e.left()).toEqual(['Tent mine!', 'Tent theirs', 'End'])
	})
	it.each([['Keep mine', MINE], ['Keep both', BOTH]])('the tab left and come back to: the notice is there, and %s leaves no copy too many', async (button, want) => {
		const e = await conflicted()
		e.type('')
		e.leave()
		// The app's store answers with what it was handed.
		await e.come(copy(e.onchange.mock.calls.at(-1)![0]))
		await e.settle()
		expect(e.shown()).toEqual(MINE)
		e.press(button)
		await e.settle()
		expect(e.shown()).toEqual(want)
		expect(e.saved()).toEqual(want)
	})
	it('a change made elsewhere to the page that holds both comes in without the copy, and the notice stays', async () => {
		const e = await conflicted()
		await vi.advanceTimersByTimeAsync(20_000)
		const both = copy(e.onchange.mock.calls.at(-1)![0]) as Json
		both.content!.push(p('n', 'New'))
		await e.come(both)
		await e.settle()
		expect(e.shown()).toEqual([...MINE, 'New'])
		e.press('Keep both')
		await e.settle()
		expect(e.saved()).toEqual([...BOTH, 'New'])
	})
	it.each([['my', 0, ['Tent theirs', 'End']], ['the other', 1, MINE]])('%s version deleted elsewhere from the page that holds both answers it', async (_, gone, want) => {
		const e = await conflicted()
		await vi.advanceTimersByTimeAsync(20_000)
		const both = copy(e.onchange.mock.calls.at(-1)![0]) as Json
		both.content!.splice(gone as number, 1)
		await e.come(both)
		await e.settle()
		expect(e.shown()).toEqual(want)
		expect(screen.queryByRole('button', { name: 'Keep both' })).toBeNull()
	})
	it('a page that can’t be read coming next keeps both here', async () => {
		const e = await conflicted()
		await e.come({ type: 'nonsense' })
		await e.settle()
		expect(e.shown()).toEqual(MINE)
		e.press('Save mine instead')
		await e.settle()
		expect(e.saved()).toEqual(BOTH)
	})
	it('the app shows it itself: only my version is saved', async () => {
		const e = await conflicted({ onconflict: () => true })
		expect(e.saved()).toEqual(MINE)
		e.type('!')
		e.unmount()
		expect(e.saved()).toEqual(['Tent mine!', 'End'])
	})
	it('an onconflict that throws leaves it to the notice', async () => {
		const e = await conflicted({ onconflict: () => { throw new Error('broken') } })
		expect(e.saved()).toEqual(BOTH)
		screen.getByRole('button', { name: 'Keep both' })
	})
})

describe('a page that comes in while the code that joins two versions can’t load', () => {
	const THEIRS = page(p('a', 'Tent'), p('t', 'Theirs'), p('z', 'End'))
	const JOINED = ['Tent mine', 'Theirs', 'End']
	async function apart() {
		net.on = false
		const e = open()
		e.type(' mine')
		await e.come(THEIRS)
		await e.settle()
		return e
	}
	it('is not saved over, and the person is told', async () => {
		const e = await apart()
		e.type(' more')
		await e.settle()
		await vi.advanceTimersByTimeAsync(30_000)
		e.handle.flush()
		expect(e.onchange).not.toHaveBeenCalled()
		expect(e.shown()).toEqual(['Tent mine more', 'End'])
		expect(document.body.textContent).toMatch(/isn.t saved/)
	})
	it('joins as soon as the code loads: at the next typing', async () => {
		const e = await apart()
		await vi.advanceTimersByTimeAsync(20_000)
		net.on = true
		e.type('!')
		await e.settle()
		await e.settle()
		expect(e.saved()).toEqual(['Tent mine!', 'Theirs', 'End'])
		expect(document.body.textContent).not.toMatch(/isn.t saved/)
	})
	it('or when the connection returns', async () => {
		const e = await apart()
		net.on = true
		window.dispatchEvent(new Event('online'))
		await e.settle()
		await e.settle()
		expect(e.shown()).toEqual(JOINED)
		expect(e.saved()).toEqual(JOINED)
	})
	it('Save mine instead saves mine', async () => {
		const e = await apart()
		e.press('Save mine instead')
		await e.settle()
		expect(e.saved()).toEqual(MINE)
		expect(document.body.textContent).not.toMatch(/isn.t saved/)
	})
	it('the page or the tab closed hands over both', async () => {
		const e = await apart()
		e.leave()
		expect(e.left()).toEqual(JOINED)
		e.unmount()
		expect(e.saved()).toEqual(JOINED)
	})
	it('the tab left and come back to joins once, with nothing twice', async () => {
		const e = await apart()
		e.leave()
		net.on = true
		window.dispatchEvent(new Event('online'))
		await e.settle()
		await e.settle()
		expect(e.shown()).toEqual(JOINED)
		expect(e.saved()).toEqual(JOINED)
	})
	it('the same block changed on both sides: closing hands over both', async () => {
		net.on = false
		const e = open()
		e.type(' mine')
		await e.come(page(p('a', 'Tent theirs'), p('z', 'End')))
		await e.settle()
		e.unmount()
		expect(e.saved()).toEqual(BOTH)
	})
	it('words saved a moment ago, and not in the page that comes in, are kept however long it takes', async () => {
		net.on = false
		const e = open()
		e.type(' mine')
		await e.settle()
		await e.come(THEIRS)
		await vi.advanceTimersByTimeAsync(30_000)
		net.on = true
		window.dispatchEvent(new Event('online'))
		await e.settle()
		await e.settle()
		expect(e.shown()).toEqual(JOINED)
	})
	it('the tab closed while it is still loading hands over both', async () => {
		const e = open()
		e.type(' mine')
		await e.come(THEIRS)
		e.unmount()
		expect(e.saved()).toEqual(JOINED)
	})
})
