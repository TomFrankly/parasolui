// A source that can't delete rows shows no Delete anywhere, and its keys delete nothing: the row menu,
// the selection bar, a page's ⋯ menu, the keys of every layout and the actions a host gives an app.
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import type { Action } from '@parasolui/ui/actions'
import ViewHost from './ViewHost.svelte'
import { MemorySource } from './sources/memory.svelte'
import type { ViewModel } from './view-model.svelte'
import { makeView, type Abilities, type Field, type ViewConfig } from './core'
import { loadAll } from './load-all'

beforeAll(loadAll)
afterEach(cleanup)

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'stage', name: 'Stage', type: 'choice', options: [{ id: 'todo', label: 'To do', hue: 'gray' }] },
	{ id: 'day', name: 'Day', type: 'date' },
]
const IDS = ['r0', 'r1', 'r2']
const today = new Date().toISOString().slice(0, 10)
const KINDS: ViewConfig['kind'][] = ['table', 'list', 'gallery', 'board', 'calendar']

type Shown = { kind?: ViewConfig['kind']; opened?: string }
function open(can: Partial<Abilities>, { kind = 'table', opened }: Shown = {}) {
	const source = new MemorySource(structuredClone(FIELDS), IDS.map((id) => ({ id, values: { name: id, stage: 'todo', day: today } })))
	source.can = { ...source.can, ...can }
	const view = $state({ ...makeView(source.fields, { kind }), ...(kind === 'board' ? { group: { field: 'stage', collapsed: [] } } : {}) })
	const { component } = render(ViewHost, { props: { source, view, opened: opened ?? null } })
	flushSync()
	const host = component as unknown as { model(): ViewModel; actions(): Action[] }
	return { source, host, vm: host.model() }
}
type Opened = ReturnType<typeof open>
const at = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
/** Whatever on screen offers to delete, by what it says or is. */
const deletes = () => [...document.querySelectorAll<HTMLElement>('button, [role="menuitem"]')].filter((el) => /^(Delete|Move to Trash)\b/.test(el.getAttribute('aria-label') ?? el.textContent!.trim())).map((el) => el.dataset.testid ?? el.getAttribute('aria-label'))

/** Each place: the view it's in, and what opens it and waits until it's drawn. */
const PLACES: Record<string, { of: Shown; show: (o: Opened) => Promise<void> }> = {
	...Object.fromEntries(
		KINDS.map((kind) => [
			`the row menu (${kind})`,
			{
				of: { kind },
				show: async ({ vm }: Opened) => {
					vm.menu = { x: 5, y: 5, row: 'r1' }
					await waitFor(() => expect(document.querySelector('[role="menuitem"]')).not.toBeNull())
				},
			},
		]),
	),
	'the selection bar': {
		of: {},
		show: async ({ vm }) => {
			vm.sel.pickRow('r0')
			vm.sel.pickRow('r1', 'toggle')
			await waitFor(() => expect(at('bulk-bar')).not.toBeNull())
		},
	},
	'a page’s menu': {
		of: { opened: 'r1' },
		show: async () => {
			await waitFor(() => expect(at('page-more')).not.toBeNull())
			at('page-more')!.focus()
			await fireEvent.keyDown(at('page-more')!, { key: 'Enter' })
			await waitFor(() => expect(document.querySelector('[role="menuitem"], [role="menuitemcheckbox"]')).not.toBeNull())
		},
	},
}

/** Presses Delete, then Backspace, with two rows selected; the rows left. */
async function press({ source, vm }: Opened) {
	for (const key of ['Delete', 'Backspace']) {
		vm.sel.pickRow('r0')
		vm.sel.pickRow('r1', 'toggle')
		flushSync()
		await waitFor(() => expect(vm.root).toBeTruthy())
		vm.root!.focus()
		await fireEvent.keyDown(vm.root!, { key })
	}
	return source.rows
}
const deleteAction = ({ host, vm }: Opened) => {
	vm.sel.pickRow('r0')
	return host.actions().find((a) => a.id === 'view.delete')!
}

const CANNOT: [string, Partial<Abilities>][] = [
	['its values can be edited', { edit: true, removeRows: false }],
	['nothing in it can be changed', { edit: false }],
]

describe('a source that can’t delete rows', () => {
	for (const [name, place] of Object.entries(PLACES)) {
		it(`${name}: has Delete when rows can be deleted, else none`, async () => {
			const can = open({}, place.of)
			await place.show(can)
			expect(deletes()).toHaveLength(1)
			for (const [, cannot] of CANNOT) {
				cleanup()
				const o = open(cannot, place.of)
				await place.show(o)
				expect(deletes()).toEqual([])
			}
		})
	}

	for (const kind of KINDS)
		it(`the keys (${kind}): delete the selected rows when they can be, else nothing`, async () => {
			expect(await press(open({}, { kind }))).toEqual(['r2'])
			for (const [, cannot] of CANNOT) {
				cleanup()
				expect(await press(open(cannot, { kind }))).toEqual(IDS)
			}
		})

	it('the action a host gives an app is off', () => {
		expect(deleteAction(open({})).enabled!()).toBe(true)
		for (const [why, cannot] of CANNOT) {
			cleanup()
			const o = open(cannot)
			expect(deleteAction(o).enabled!(), why).toBe(false)
			void deleteAction(o).run()
			expect(o.source.rows, why).toEqual(IDS)
		}
	})
})
