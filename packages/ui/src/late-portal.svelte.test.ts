// The kit's popup contents draw nothing before they first open, and keep their place in the layer (LatePortal).
import { cleanup, render, screen } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import Fixture from './LatePortalFixture.test.svelte'
import ShellFixture from './LatePortalShellFixture.test.svelte'

const KINDS = ['menu', 'popover', 'select', 'combobox', 'tooltip', 'dialog', 'surface', 'app']
let layer: HTMLElement
beforeEach(() => {
	layer = document.body.appendChild(document.createElement('div'))
	layer.setAttribute('data-parasol-floating-layer', '')
})
afterEach(() => {
	cleanup()
	expect(layer.childNodes.length, 'nothing left behind').toBe(0)
	layer.remove()
})
const settle = async () => {
	for (let i = 0; i < 4; i++) {
		await tick()
		flushSync()
	}
}
function draw(open: Record<string, boolean> = {}, kept = false, mounted?: () => Record<string, boolean>) {
	const props = $state({ open, kept, mounted })
	render(Fixture, { props })
	flushSync()
	return props
}
const shown = (kind: string) => layer.querySelector<HTMLElement>(kind === 'combobox' ? '[data-slot=combobox-content]' : `[data-is=${kind}]`)
/** What's in the layer, by kind, in the order it's stacked. */
const stack = () => [...layer.querySelectorAll<HTMLElement>('[data-is], [data-slot=combobox-content]')].map((e) => e.dataset.is ?? 'combobox')

describe('a popup content nobody has opened', () => {
	it('is one empty text node, or a card dialog’s empty box', async () => {
		draw()
		await settle()
		expect([...layer.childNodes].map((n) => (n instanceof HTMLElement ? n.outerHTML : n.nodeValue))).toEqual(KINDS.map((k) => (k === 'surface' ? '<div data-slot="dialog-card-box" hidden=""></div>' : '')))
	})

	it.each(KINDS)('%s: opens from code, is named by its trigger while open, and closes', async (kind) => {
		const props = draw()
		const trigger = screen.getByTestId(kind)
		expect(trigger.getAttribute('aria-controls')).toBeNull()
		props.open[kind] = true
		await settle()
		const content = shown(kind)
		expect(content).not.toBeNull()
		expect(stack()).toEqual([kind])
		const named = kind === 'tooltip' ? 'aria-describedby' : 'aria-controls'
		if (kind !== 'select') expect(trigger.getAttribute(named)).toBe(content!.id)
		props.open[kind] = false
		flushSync()
		// Bits UI takes it away, once its closing animation has run: what it's drawn by stays.
		expect(layer.childNodes.length).toBeGreaterThan(KINDS.length)
		await settle()
		await new Promise((r) => setTimeout(r, 60))
		expect(shown(kind)).toBeNull()
	})

	it.each(KINDS)('%s: is drawn at once when it starts open', async (kind) => {
		draw({ [kind]: true })
		await settle()
		expect(stack()).toEqual([kind])
	})

	it.each(KINDS)('%s: is gone when it closes as it mounts', async (kind) => {
		draw({ [kind]: true }, false, () => ({}))
		await settle()
		await expect.poll(() => shown(kind)).toBeNull()
		await expect.poll(() => document.body.style.pointerEvents + document.body.style.overflow).toBe('')
		// And still opens.
		cleanup()
		const props = draw({ [kind]: true }, false, () => ({}))
		await settle()
		props.open = { [kind]: true }
		await settle()
		expect(stack()).toEqual([kind])
	})

	it('is drawn at once with `forceMount`', async () => {
		draw({}, true)
		await settle()
		expect(stack()).toEqual(['popover'])
	})

	it('is stacked by where it is in the page, whatever opened first', async () => {
		const props = draw()
		for (const kind of ['surface', 'tooltip', 'popover', 'dialog']) {
			props.open[kind] = true
			await settle()
		}
		expect(stack()).toEqual(['popover', 'tooltip', 'dialog', 'surface'])
	})

	it('a submenu too: its place, then its rows', async () => {
		draw({ menu: true })
		await settle()
		expect(stack()).toEqual(['menu'])
		screen.getByTestId('sub').click()
		await settle()
		expect(stack()).toEqual(['menu', 'sub'])
	})
})

describe('a popup open from the start in a DesktopShell', () => {
	// The shell's layer is there only once the page is drawn. A popup drawn in `body` first and drawn again in
	// the layer left the first one's lock on the page, which took no more clicks once the popup closed.
	it.each(['menu', 'select', 'dialog', 'surface'])('%s: leaves the page unlocked when it closes', async (kind) => {
		const props = $state({ open: { [kind]: true } as Record<string, boolean> })
		render(ShellFixture, { props })
		await settle()
		const content = document.querySelectorAll(`[data-is=${kind}]`)
		expect(content.length).toBe(1)
		expect(content[0].closest('.parasol-desktop-layer')).not.toBeNull()
		expect(document.body.style.pointerEvents).toBe('none')
		props.open[kind] = false
		await settle()
		await expect.poll(() => document.body.style.pointerEvents + document.body.style.overflow).toBe('')
	})
})
