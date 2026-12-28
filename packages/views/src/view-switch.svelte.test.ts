// Switching views never shows an empty page: the other saved views' layouts load while the browser is
// idle, and one asked for sooner shows its skeleton from the first frame until its code is in.
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte'
import { createRawSnippet, flushSync, tick } from 'svelte'
import ViewHost from './ViewHost.svelte'
import { MemorySource } from './sources/memory.svelte'
import { makeView, type ViewConfig, type ViewKind } from './core'
import type { Field } from './core/model'
import { layoutOf } from './layouts'

afterEach(cleanup)

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'when', name: 'When', type: 'date' },
]
const heading = createRawSnippet(() => ({ render: () => '<h2>The project</h2>' }))

function show(kinds: ViewKind[], props: Record<string, unknown> = {}) {
	const source = new MemorySource(structuredClone(FIELDS), [{ id: 'a', values: { name: 'Row A' } }])
	const all: ViewConfig[] = $state(kinds.map((kind) => makeView(source.fields, { id: kind, name: `The ${kind}`, kind })))
	const shown = $state({ id: kinds[0] as string })
	const views = { get all(): ViewConfig[] { return all }, select: (id: string): void => void (shown.id = id) }
	const view = (): ViewConfig => all.find((v) => v.id === shown.id)!
	const { component: host } = render(ViewHost, { source, views, preload: 'use', ...props, get view() { return view() } } as never)
	flushSync()
	return { views, host: host as unknown as { focus(): void } }
}

// In order: a layout's code is one module for the whole file, so what needs it not loaded comes first.
describe('the first view', () => {
	it('builds no skeleton for a quick load: a hidden one slows the first rows', async () => {
		expect(layoutOf('table').loaded()).toBeUndefined()
		show(['table'])
		expect(screen.queryByTestId('view-skeleton')).toBeNull()
		await screen.findByText('Row A', undefined, { timeout: 5000 })
	})
})

describe('switching views', () => {
	it('draws the skeleton at once while the layout’s code is on its way, then the layout', async () => {
		await layoutOf('table').load()
		const { views } = show(['table', 'gallery'])
		expect(screen.queryByTestId('view-skeleton')).toBeNull()
		expect(layoutOf('gallery').loaded()).toBeUndefined()
		views.select('gallery')
		flushSync()
		expect(screen.getByTestId('view-skeleton')).toHaveAttribute('data-shown')
		expect(screen.getByTestId('view-skeleton')).toHaveAttribute('data-kind', 'gallery')
		await screen.findByText('Row A', undefined, { timeout: 5000 })
		expect(screen.queryByTestId('view-skeleton')).toBeNull()
	})

	it('puts the focus asked for meanwhile in the layout once it draws, unless the person has moved it', async () => {
		for (const moved of [false, true]) {
			const kind = moved ? 'calendar' : 'list'
			const { views, host } = show(['table', kind])
			expect(layoutOf(kind).loaded()).toBeUndefined()
			views.select(kind)
			flushSync()
			host.focus()
			await tick()
			await tick()
			const search = screen.getByRole('button', { name: /^Search/ })
			if (moved) search.focus()
			await layoutOf(kind).load()
			await vi.waitFor(() => expect(screen.queryByTestId('view-skeleton')).toBeNull(), { timeout: 5000 })
			await tick()
			if (moved) expect(search).toHaveFocus()
			else expect(screen.getByTestId('list')).toHaveFocus()
			cleanup()
		}
	})

	it('loads the other views’ layouts while idle, unless told not to', async () => {
		show(['table', 'board'], { preload: 'use' })
		await new Promise((r) => setTimeout(r, 400))
		expect(layoutOf('board').loaded()).toBeUndefined()
		cleanup()
		show(['table', 'board'], { preload: ['layouts'] })
		await vi.waitFor(() => expect(layoutOf('board').loaded()).toBeTruthy(), { timeout: 5000 })
		// Only the ones its views use.
		expect(layoutOf('graph').loaded()).toBeUndefined()
	})
})

describe('tabs="settings"', () => {
	it('lists the views in the settings panel, the current one marked, and switches from there', async () => {
		show(['table', 'board'], { tabs: 'settings', toolbar: 'compact', heading })
		expect(screen.queryByRole('tablist', { name: 'Views' })).toBeNull()
		await fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
		const list = await screen.findByRole('navigation', { name: 'Views' }, { timeout: 5000 })
		expect(within(list).getByRole('button', { name: 'The table' })).toHaveAttribute('aria-current', 'true')
		await fireEvent.click(within(list).getByRole('button', { name: 'The board' }))
		expect(within(screen.getByRole('navigation', { name: 'Views' })).getByRole('button', { name: 'The board' })).toHaveAttribute('aria-current', 'true')
	})

	it('is the only place that lists them there', async () => {
		show(['table', 'board'])
		await fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
		await screen.findByTestId('settings-layout', undefined, { timeout: 5000 })
		expect(screen.queryByRole('navigation', { name: 'Views' })).toBeNull()
	})
})

describe('a heading', () => {
	it('is drawn once, over a table as over a list', async () => {
		await layoutOf('list').load()
		show(['table'], { heading })
		expect(screen.getAllByText('The project')).toHaveLength(1)
		cleanup()
		show(['list'], { heading })
		expect(screen.getAllByText('The project')).toHaveLength(1)
		expect(screen.getByText('The project').closest('[data-testid="list"]')).not.toBeNull()
	})
})
