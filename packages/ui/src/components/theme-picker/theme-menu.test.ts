// ThemeMenu's picker loads apart from its button: fetched on intent (a press, focus, opening), shown
// at once when it's in, and while it isn't, a wait with the picker's search at its place that keeps
// what's typed, or a failure with Try again. The picker's code is swapped for one each test holds.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import ThemeMenu from './theme-menu.svelte'
import { createTheme } from '../../theme.svelte'
import { createLook } from '../../look.svelte'
import { loadLater, type LoadLater } from '../../load-later.svelte'

const held = vi.hoisted(() => ({ code: undefined as unknown as LoadLater<unknown> }))
vi.mock('./picker-code.svelte', () => ({
	themePicker: {
		get name() {
			return held.code.name
		},
		get current() {
			return held.code.current
		},
		get error() {
			return held.code.error
		},
		get loading() {
			return held.code.loading
		},
		load: () => held.code.load(),
		preload: () => held.code.preload(),
	},
}))

type Gate = { resolve: () => void; reject: (err: Error) => void }
let gates: Gate[] = []
const fetch = vi.fn(
	() =>
		new Promise<{ default: unknown }>((resolve, reject) => {
			gates.push({ resolve: () => void import('./theme-picker.svelte').then(resolve), reject })
		}),
)
/** Lets the last fetch of the picker's code arrive. */
const arrive = () => gates.at(-1)!.resolve()

// The picker's module graph is transformed once here, so a test's wait for it is only its own.
beforeAll(() => import('./theme-picker.svelte'))
beforeEach(() => {
	gates = []
	fetch.mockClear()
	held.code = loadLater(fetch, 'The theme picker', (m: { default: unknown }) => m.default)
})
afterEach(cleanup)

const button = () => screen.getByTestId('theme-open')
const pickerSearch = () => screen.findByRole('combobox', { name: 'Search themes' })

describe('ThemeMenu', () => {
	it('fetches nothing until the button is wanted, then the picker once', async () => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu' }) })
		expect(fetch).not.toHaveBeenCalled()
		await fireEvent.pointerDown(button())
		expect(fetch).toHaveBeenCalledTimes(1)
		await fireEvent.click(button())
		expect(fetch).toHaveBeenCalledTimes(1)
	})

	it('opened by the pointer before the picker is in: its search waits at its place and what is typed carries over', async () => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu', fallback: 'light' }) })
		await fireEvent.click(button())
		const wait = await screen.findByTestId('theme-picker-wait-search')
		expect(wait).toHaveAttribute('placeholder', 'Search themes')
		await fireEvent.input(wait, { target: { value: 'sep' } })
		arrive()
		const search = await pickerSearch()
		await waitFor(() => expect(search).toHaveValue('sep'))
		expect(search).toHaveFocus()
		expect(screen.queryByTestId('theme-picker-wait')).toBeNull()
		expect(screen.getAllByRole('option').map((o) => o.dataset.galleryCard)).toEqual(['sepia'])
	})

	// Where the focus lands inside is the browser's to say (jsdom finds nothing tabbable, so Bits UI
	// focuses the popover itself); here, that the keys open it whole and the focus goes into it.
	it.each(['Enter', ' '])('opens whole from the keyboard (%j) once the picker is in, the focus inside it', async (key) => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu' }) })
		button().focus()
		const loaded = held.code.load()
		arrive()
		await loaded
		await fireEvent.keyDown(button(), { key })
		flushSync()
		// The first frame it's open in has the picker, not the wait.
		expect(screen.getByTestId('theme-picker')).toBeInTheDocument()
		expect(screen.queryByTestId('theme-picker-wait')).toBeNull()
		await waitFor(() => expect(screen.getByTestId('theme-menu').contains(document.activeElement)).toBe(true))
	})

	it("says so when the picker doesn't load, and Try again brings it", async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu' }), open: true })
		await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
		gates[0].reject(new TypeError('Failed to fetch dynamically imported module'))
		const alert = await screen.findByRole('alert')
		expect(alert).toHaveTextContent("The theme picker didn't load.")
		await fireEvent.click(screen.getByTestId('theme-picker-wait-retry'))
		expect(fetch).toHaveBeenCalledTimes(2)
		arrive()
		await pickerSearch()
		expect(screen.queryByRole('alert')).toBeNull()
		log.mockRestore()
	})

	it('opened on the look before the picker is in: no search waits, and the first setting takes the keyboard once it arrives', async () => {
		const theme = createTheme({ key: 'test:theme-menu' })
		const look = createLook({ key: 'test:theme-menu-look', theme })
		render(ThemeMenu, { theme, look, open: true, page: 'look' })
		const wait = await screen.findByTestId('theme-picker-wait')
		expect(wait.querySelector('input')).toBeNull()
		arrive()
		const page = await screen.findByTestId('theme-look')
		await waitFor(() => expect(page.querySelector('.parasol-theme-look-body')?.contains(document.activeElement)).toBe(true))
	})
})
