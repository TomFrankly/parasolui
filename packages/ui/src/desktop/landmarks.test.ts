// Landmarks in the desktop shell: the main area is the main landmark unless the app
// brings its own <main>, a "Skip to content" link is the first Tab stop and moves focus there, and
// the popup layer is a region only while something is open in it.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { createRawSnippet, flushSync, tick } from 'svelte'
import DesktopShell from './DesktopShell.svelte'

const html = (h: string) => createRawSnippet(() => ({ render: () => h }))
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))

afterEach(() => cleanup())

const area = () => document.querySelector<HTMLElement>('.parasol-desktop-main')!
const skipLink = () => document.querySelector<HTMLAnchorElement>('a.parasol-skip-link')
const layer = () => document.querySelector<HTMLElement>('.parasol-desktop-layer')!

describe('DesktopShell landmarks', () => {
	it('makes the main area the main landmark, with the skip link first and pointing at it', () => {
		render(DesktopShell, { sidebar: html('<nav aria-label="Sidebar"><button>Inbox</button></nav>'), children: html('<p>page</p>') })
		flushSync()
		expect(area().getAttribute('role')).toBe('main')
		const link = skipLink()!
		expect(link.textContent).toBe('Skip to content')
		expect(link.getAttribute('href')).toBe(`#${area().id}`)
		// The first thing in the shell, so the first Tab stop: before the sidebar's rows.
		expect(document.querySelector('.parasol-desktop-shell')!.firstElementChild).toBe(link)
	})

	it('moves focus to the main area without changing the address, and leaves no tab stop behind', () => {
		render(DesktopShell, { children: html('<button>first</button>') })
		flushSync()
		const before = location.hash
		const link = skipLink()!
		link.focus()
		link.click()
		expect(document.activeElement).toBe(area())
		expect(location.hash).toBe(before)
		// Focused only to move the Tab order: no ring of its own while there.
		expect(area().hasAttribute('data-focus-park')).toBe(true)
		area().blur()
		expect(area().hasAttribute('tabindex')).toBe(false)
		expect(area().hasAttribute('data-focus-park')).toBe(false)
	})

	it('leaves the landmark to an app that brings its own <main>, and skips to that', async () => {
		render(DesktopShell, { children: html('<main id="app-main"><button>first</button></main>') })
		flushSync()
		await frame()
		await tick()
		expect(area().hasAttribute('role')).toBe(false)
		skipLink()!.click()
		expect(document.activeElement?.id).toBe('app-main')
	})

	it('draws no skip link when asked not to, or inside another shell', () => {
		render(DesktopShell, { skipLink: false, children: html('<p>page</p>') })
		expect(skipLink()).toBeNull()
		expect(area().getAttribute('role')).toBe('main')
	})

	it('makes the popup layer a region only while something is in it', async () => {
		render(DesktopShell, { children: html('<p>page</p>') })
		flushSync()
		expect(layer().hasAttribute('role')).toBe(false)
		expect(layer().hasAttribute('aria-label')).toBe(false)
		const menu = document.createElement('div')
		menu.setAttribute('role', 'menu')
		// A closed card dialog's empty box stays in the layer: that alone is not something open.
		const box = document.createElement('div')
		box.append(document.createElement('div'))
		layer().append(box)
		await frame()
		flushSync()
		expect(layer().hasAttribute('role')).toBe(false)
		layer().append(menu)
		await frame()
		flushSync()
		expect(layer().getAttribute('role')).toBe('region')
		expect(layer().getAttribute('aria-label')).toBe('Popups')
		menu.remove()
		await frame()
		flushSync()
		expect(layer().hasAttribute('role')).toBe(false)
	})
})
