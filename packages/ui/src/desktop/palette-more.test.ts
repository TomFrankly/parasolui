// Long lists in the palette: a page that gives its first rows and `more`, and `finds` as a function.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import CommandPalette from './CommandPalette.svelte'
import { ActionRegistry, type Action, type Item } from '../actions'
import { setKitHost } from '../host'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })
afterEach(async () => {
	await new Promise((r) => requestAnimationFrame(r))
	cleanup()
	localStorage.clear()
	ran = []
})

const settle = async () => {
	for (let i = 0; i < 8; i++) {
		await Promise.resolve()
		await tick()
	}
}
async function type(text: string) {
	await fireEvent.input(screen.getByRole('combobox'), { target: { value: text } })
	await settle()
}
const labels = () => screen.queryAllByRole('option').map((o) => o.querySelector('.parasol-palette-label')?.textContent)
const highlighted = () => document.querySelector('[role=option][data-active] .parasol-palette-label')?.textContent
const key = (k: string) => fireEvent.keyDown(screen.getByRole('combobox'), { key: k })

/** Enter; the row runs in the next frame. */
const choose = async () => {
	await key('Enter')
	await new Promise((r) => requestAnimationFrame(r))
}

let ran: string[] = []
const note = (i: number): Item => ({ id: `n${i}`, label: `Note ${i}`, run: () => ran.push(`n${i}`) })
/** An app's 1,000 notes: `asked` is each limit it was asked with, `made` the rows it made. */
function notes(over: Partial<Action> = {}) {
	const asked: (number | undefined)[] = []
	let made = 0
	const page = (limit?: number) => {
		asked.push(limit)
		const rows = Array.from({ length: Math.min(limit ?? 1000, 1000) }, (_, i) => note(i))
		made += rows.length
		return Object.assign(rows, { more: rows.length < 1000 })
	}
	const actions = new ActionRegistry().register({ id: 'theme', label: 'Theme', run() {} }, { id: 'open', label: 'Open…', page, run() {}, ...over })
	return { actions, asked, made: () => made }
}

describe('a page that gives its first rows', () => {
	it('is asked for the rest only once something is typed', async () => {
		const app = notes()
		render(CommandPalette, { open: true, actions: app.actions })
		await settle()
		expect(app.asked).toEqual([50])
		await type('note 90')
		expect(app.asked).toEqual([50, undefined])
		expect(labels().slice(0, 3)).toEqual(['Note 90', 'Note 900', 'Note 901'])
		await type('note 90')
		await type('note 91')
		expect(app.asked).toEqual([50, undefined])
	})

	it('that a search among the commands leaves out isn’t asked then', async () => {
		const app = notes({ pageSearched: false })
		render(CommandPalette, { open: true, actions: app.actions })
		await settle()
		await type('note 900')
		expect(app.asked).toEqual([50])
		expect(labels()).toEqual([])
	})

	it('shows them, and the rest near their end with the highlight where it was', async () => {
		const app = notes()
		render(CommandPalette, { open: true, actions: app.actions, at: 'open' })
		await settle()
		expect(labels()).toHaveLength(50)
		for (let i = 0; i < 39; i++) await key('ArrowDown')
		await settle()
		expect(app.asked).toEqual([50, 50])
		await key('ArrowDown')
		await settle()
		expect(app.asked).toEqual([50, 50, undefined])
		await choose()
		expect(ran).toEqual(['n40'])
	})

	it('has the rest in time for a page down that passes their end, with the highlight scrolled out of sight', async () => {
		// Twelve rows of 32px show, so a page down moves 11: from row 39 to 50, the first one not given yet.
		const px = (name: 'clientHeight' | 'offsetHeight', of: string, value: number) =>
			vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
				return this.classList.contains(of) ? value : 0
			})
		const mocks = [px('clientHeight', 'parasol-palette-list', 400), px('offsetHeight', 'parasol-palette-row', 32)]
		try {
			const app = notes({ page: (limit?: number) => Object.assign(Array.from({ length: limit ?? 1000 }, (_, i) => ({ ...note(i), current: i === 39 })), { more: !!limit }) })
			render(CommandPalette, { open: true, actions: app.actions, at: 'open' })
			await settle()
			await key('PageDown')
			await settle()
			await choose()
			expect(ran).toEqual(['n50'])
		} finally {
			for (const m of mocks) m.mockRestore()
		}
	})

	it.each([['End'], ['ArrowUp']])('goes to the last of all its rows with %s', async (to) => {
		const app = notes()
		render(CommandPalette, { open: true, actions: app.actions, at: 'open' })
		await settle()
		await key(to)
		await settle()
		await choose()
		expect(ran).toEqual(['n999'])
	})

	it('waits at the last of its first rows while the rest is coming', async () => {
		let give = (_: Item[]) => {}
		const page = (limit?: number) => (limit ? Object.assign([note(0), note(1)], { more: true }) : new Promise<Item[]>((done) => (give = done)))
		render(CommandPalette, { open: true, actions: new ActionRegistry().register({ id: 'open', label: 'Open…', page, run() {} }), at: 'open' })
		await settle()
		for (let i = 0; i < 3; i++) await key('ArrowDown')
		await tick()
		expect(highlighted()).toBe('Note 1')
		give([note(0), note(1), note(2)])
		await settle()
		expect(highlighted()).toBe('Note 1')
		await key('ArrowDown')
		await tick()
		expect(highlighted()).toBe('Note 2')
	})

	it('filters all of it, not only the first rows', async () => {
		const app = notes()
		render(CommandPalette, { open: true, actions: app.actions, at: 'open' })
		await settle()
		await type('note 900')
		expect(labels()).toEqual(['Note 900'])
	})

	it('with a `search` is never asked for the rest by typing', async () => {
		const app = notes({ search: (q) => [note(Number(q)), note(1)] })
		render(CommandPalette, { open: true, actions: app.actions, at: 'open' })
		await settle()
		await type('900')
		expect(labels()).toEqual(['Note 900', 'Note 1'])
		// What was found is a list of its own: past its last row is its first.
		await key('ArrowDown')
		await key('ArrowDown')
		await tick()
		expect(highlighted()).toBe('Note 900')
		expect(app.asked).toEqual([50, 50])
	})

	it('still gives Recent a row that isn’t among them, and never one that is gone', async () => {
		localStorage.setItem('t:recent', JSON.stringify(['open/n900', 'open/deleted']))
		const app = notes()
		const { rerender } = render(CommandPalette, { open: true, actions: app.actions, remember: 't:recent' })
		await settle()
		expect(labels()).toEqual(['Note 900', 'Theme', 'Open…'])
		expect(app.asked).toEqual([50, undefined])
		localStorage.setItem('t:recent', JSON.stringify(['open/n3', 'open/deleted']))
		await rerender({ open: false })
		await rerender({ open: true })
		await settle()
		expect(labels()).toEqual(['Note 3', 'Theme', 'Open…'])
		expect(app.asked).toEqual([50, undefined, 50, undefined])
	})

	it('keeps its first rows when the rest can’t be had', async () => {
		const actions = new ActionRegistry().register({ id: 'open', label: 'Open…', run() {}, page: (limit) => (limit ? Object.assign([note(0), note(1)], { more: true }) : Promise.reject(new Error('Offline'))) })
		render(CommandPalette, { open: true, actions, at: 'open' })
		await settle()
		expect(labels()).toEqual(['Note 0', 'Note 1'])
	})
})

describe('finds as a function', () => {
	it('is asked for what’s typed, and shows an answer at hand with the letter', async () => {
		const finds = vi.fn((q: string, limit: number) => Array.from({ length: 9 }, (_, i) => ({ ...note(i), label: `${q} ${i} of ${limit}` })))
		render(CommandPalette, { open: true, actions: notes({ pageSearched: false }).actions, finds, findLimit: 2 })
		await settle()
		expect(finds).not.toHaveBeenCalled()
		await fireEvent.input(screen.getByRole('combobox'), { target: { value: 'the' } })
		await tick()
		expect(finds.mock.calls).toEqual([['the', 2]])
		expect(labels()).toEqual(['Theme', 'the 0 of 2', 'the 1 of 2'])
		expect(screen.getAllByRole('option')[1]!.querySelector('b')?.textContent).toBe('the')
		await type('')
		expect(labels()).toEqual(['Theme', 'Open…'])
	})

	it('shows only the latest answer, the last one until it comes, and nothing for one that fails', async () => {
		const waiting = new Map<string, (rows: Item[]) => void>()
		const finds = (q: string) => (q === 'bad' ? Promise.reject(new Error('Offline')) : new Promise<Item[]>((done) => waiting.set(q, done)))
		render(CommandPalette, { open: true, actions: new ActionRegistry(), finds })
		await settle()
		await type('a')
		// Still coming: nothing says that nothing matches.
		expect(document.querySelector('.parasol-palette-none')).toBeNull()
		waiting.get('a')!([note(1)])
		await settle()
		expect(labels()).toEqual(['Note 1'])
		await type('ab')
		expect(labels()).toEqual(['Note 1'])
		await type('abc')
		waiting.get('abc')!([note(3)])
		await settle()
		waiting.get('ab')!([note(2)])
		await settle()
		expect(labels()).toEqual(['Note 3'])
		await type('bad')
		expect(labels()).toEqual([])
		expect(document.querySelector('.parasol-palette-none')?.textContent).toBe('Nothing matches “bad”.')
	})
})
