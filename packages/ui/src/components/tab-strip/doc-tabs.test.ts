// The row draws what its tabs and the open one say, whatever changed; and another tab opened, or an
// arrow key, works out the two tabs it touches, however many there are.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, tick, unmount } from 'svelte'
import { SvelteMap } from 'svelte/reactivity'
import DocTabs, { type DocTab } from './doc-tabs.svelte'

/** Attributes the tabs' effects work out, whether or not they then change. */
const worked = vi.hoisted(() => ({ out: 0 }))
vi.mock('svelte/internal/client', async (real) => {
	const svelte = await real<{ set_attribute(...a: unknown[]): void }>()
	return { ...svelte, set_attribute: (...a: unknown[]) => (worked.out++, svelte.set_attribute(...a)) }
})

globalThis.ResizeObserver ??= class {
	observe() {}
	unobserve() {}
	disconnect() {}
} as typeof ResizeObserver

let app: Record<string, unknown> | undefined
const host = document.createElement('div')
afterEach(async () => {
	if (app) await unmount(app)
	app = undefined
	host.remove()
})
function draw(items: DocTab[], value: string) {
	document.body.append(host)
	const held = new SvelteMap<string, unknown>([['items', items], ['value', value]])
	const props: { label: string; variant: 'joined'; onclose: (ids: string[]) => void; items: DocTab[]; value: string } = {
		label: 'Open documents',
		variant: 'joined',
		onclose: (ids) => void held.set('items', props.items.filter((t) => !ids.includes(t.id))),
		get items() {
			return held.get('items') as DocTab[]
		},
		set items(to) {
			held.set('items', to)
		},
		get value() {
			return held.get('value') as string
		},
		set value(to) {
			held.set('value', to)
		},
	}
	app = mount(DocTabs, { target: host, props })
	flushSync()
	return props
}
const tabs = () => [...host.querySelectorAll<HTMLElement>('[role=tab]')]
const press = async (key: string) => {
	document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
	for (let i = 0; i < 3; i++) await tick()
}

describe('DocTabs', () => {
	it('draws each tab as it is now', async () => {
		let s = 3
		const rnd = (n: number) => ((s = (s * 1664525 + 1013904223) >>> 0), Math.floor((s / 2 ** 32) * n))
		let id = 0
		const tab = (): DocTab => ({ id: `t${id++}`, label: ['Ana', 'Çi', '', 'zed'][rnd(4)], pinned: !rnd(4), dirty: !rnd(4) })
		const props = draw([tab(), tab(), tab()], 't1')
		for (let step = 0; step < 400; step++) {
			const what = rnd(7)
			const all = props.items
			const i = rnd(all.length)
			if (what === 0) props.value = ['gone', ...all.map((t) => t.id)][rnd(all.length + 1)]
			else if (what === 1) props.items = all.map((t, j) => (j === i ? { ...t, dirty: !t.dirty, label: `new ${step}` } : t))
			else if (what === 2) props.items = [...all].reverse()
			else if (what === 3 && all.length < 9) props.items = [tab(), ...all]
			else if (what === 4 && all.length > 2) props.items = all.filter((_, j) => j !== i)
			else if (what === 5) tabs()[i].click()
			else {
				tabs()[i].focus()
				await press(['ArrowRight', 'ArrowLeft', 'Home', 'End', 'Delete'][rnd(all.length > 2 ? 5 : 4)])
			}
			flushSync()
			await tick()
			const drawn = tabs().map((b) => [b.dataset.testid, b.getAttribute('aria-label') ?? b.querySelector('.parasol-dtab-label')!.textContent, b.getAttribute('aria-selected'), b.parentElement!.dataset.state, b.hasAttribute('aria-describedby')])
			expect(drawn).toEqual(props.items.map((t) => [`doc-tab-${t.id}`, t.label, String(t.id === props.value), t.id === props.value ? 'on' : 'off', !!t.dirty]))
			const stops = tabs().filter((b) => b.tabIndex === 0)
			const here = props.items.some((t) => t.id === props.value)
			expect(stops.length).toBeLessThanOrEqual(1)
			if (here) expect(stops).toHaveLength(1)
		}
	})

	it('draws two tabs again for another open one or an arrow key, not all of them', async () => {
		const drawn = async (n: number) => {
			const props = draw(Array.from({ length: n }, (_, i) => ({ id: `t${i}`, label: `Tab ${i}` })), 't1')
			worked.out = 0
			props.value = 't3'
			flushSync()
			const open = worked.out
			tabs()[3].focus()
			await tick()
			worked.out = 0
			await press('ArrowRight')
			const arrow = worked.out
			expect(document.activeElement).toBe(tabs()[4])
			await unmount(app!)
			app = undefined
			return { open, arrow }
		}
		const few = await drawn(6)
		expect(few.open).toBeGreaterThan(0)
		expect(few.arrow).toBeGreaterThan(0)
		expect(await drawn(60)).toEqual(few)
	})
})
