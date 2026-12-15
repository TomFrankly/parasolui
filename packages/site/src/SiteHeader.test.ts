import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import SiteHeader from './SiteHeader.svelte'
import AudienceSwitch from './AudienceSwitch.svelte'

const links = [
	{ label: 'Demo', href: '/demo/' },
	{ label: 'Docs', href: '/docs/', current: true },
]
const sections = [{ label: 'Themes', href: '#themes' }]
const extra = createRawSnippet((place: () => 'header' | 'menu') => ({ render: () => `<span data-place="${place()}">Extra</span>` }))

beforeAll(() => {
	// jsdom has no modal dialogs: open and close just set `open`.
	const proto = HTMLDialogElement.prototype
	if (!proto.showModal) proto.showModal = function (this: HTMLDialogElement) { this.open = true }
	if (!proto.close) proto.close = function (this: HTMLDialogElement) { this.open = false }
})
afterEach(cleanup)

describe('SiteHeader', () => {
	it('draws the wordmark, the links in order and GitHub', () => {
		const { container } = render(SiteHeader, { home: '/', logo: '/favicon.svg', links, repo: 'https://github.com/x/y' })
		const header = container.querySelector('header')!
		expect(header.querySelector('.parasol-site-mark')).toHaveTextContent('Parasol UI')
		const nav = header.querySelector('nav[aria-label="Site"]')!
		expect([...nav.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Demo', 'Docs'])
		expect(nav.querySelector('[aria-current="page"]')).toHaveTextContent('Docs')
		expect(header.querySelector('a[aria-label="Parasol UI on GitHub"]')).toHaveAttribute('href', 'https://github.com/x/y')
	})

	it('puts extra in the row and in the menu, and lists the sections in the menu', () => {
		const { container } = render(SiteHeader, { home: '/', logo: '/f.svg', links, sections, extra, repo: 'https://github.com/x/y' })
		expect(container.querySelector('.parasol-site-extra [data-place="header"]')).toBeInTheDocument()
		const menu = container.querySelector('dialog')!
		expect(menu.querySelector('[data-place="menu"]')).toBeInTheDocument()
		const rows = [...menu.querySelectorAll('nav[aria-label="Site"] a')].map((a) => a.textContent?.trim())
		expect(rows).toEqual(['Demo', 'Docs', 'GitHub'])
		expect(menu.querySelector('a[href="#themes"]')).toHaveTextContent('Themes')
	})

	it('opens the menu from the Menu button and closes it from Close', async () => {
		const { container } = render(SiteHeader, { home: '/', logo: '/f.svg', links })
		const button = container.querySelector<HTMLButtonElement>('button[aria-controls="site-menu"]')!
		const menu = container.querySelector<HTMLDialogElement>('dialog#site-menu')!
		expect(button).toHaveAttribute('aria-expanded', 'false')
		button.click()
		await waitFor(() => expect(menu.open).toBe(true))
		expect(button).toHaveAttribute('aria-expanded', 'true')
		menu.querySelector<HTMLButtonElement>('button[aria-label="Close menu"]')!.click()
		await waitFor(() => expect(menu.open).toBe(false))
	})
})

describe('AudienceSwitch', () => {
	it('is a dropdown in the header: the menu opens on the chosen side, a pick closes it and says so', async () => {
		const picks: string[] = []
		const { container } = render(AudienceSwitch, { onchange: (who: string) => picks.push(who) })
		const trigger = container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!
		const menu = container.querySelector<HTMLElement>('[role="menu"]')!
		expect(trigger).toHaveAttribute('aria-label', 'Show the page for: Human')
		expect(menu.hidden).toBe(true)
		trigger.click()
		await waitFor(() => expect(menu.hidden).toBe(false))
		const [human, agent] = [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')]
		expect(trigger).toHaveAttribute('aria-expanded', 'true')
		await waitFor(() => expect(document.activeElement).toBe(human))
		human.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
		expect(document.activeElement).toBe(agent)
		agent.click()
		await waitFor(() => expect(menu.hidden).toBe(true))
		expect(trigger).toHaveAttribute('aria-label', 'Show the page for: Agent')
		expect(document.activeElement).toBe(trigger)
		// Escape closes it without a pick.
		trigger.click()
		await waitFor(() => expect(menu.hidden).toBe(false))
		menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
		await waitFor(() => expect(menu.hidden).toBe(true))
		expect(picks).toEqual(['agent'])
	})

	it('is a radio group in the phone menu: a click or an arrow key picks, and says so', async () => {
		const picks: string[] = []
		const { container } = render(AudienceSwitch, { place: 'menu', onchange: (who: string) => picks.push(who) })
		const group = container.querySelector('[role="radiogroup"]')!
		expect(group).toHaveAttribute('aria-label', 'Show the page for')
		const [human, agent] = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
		expect(human).toHaveAttribute('aria-checked', 'true')
		expect(agent.tabIndex).toBe(-1)
		agent.click()
		await waitFor(() => expect(agent).toHaveAttribute('aria-checked', 'true'))
		expect(agent.tabIndex).toBe(0)
		agent.focus()
		agent.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
		await waitFor(() => expect(human).toHaveAttribute('aria-checked', 'true'))
		expect(document.activeElement).toBe(human)
		expect(picks).toEqual(['agent', 'human'])
	})

	it('names itself in the phone menu', () => {
		const { container } = render(AudienceSwitch, { place: 'menu' })
		expect(container).toHaveTextContent('Show the page for')
	})
})

describe('the phone menu and the address', () => {
	it('lets the page write its address again once the menu has closed and its history entry is gone', async () => {
		history.replaceState(null, '', '/page')
		const seen: string[] = []
		const { container } = render(SiteHeader, { home: '/', logo: '/f.svg', links, onmenuleave: () => seen.push(location.search) })
		container.querySelector<HTMLButtonElement>('button[aria-controls="site-menu"]')!.click()
		const menu = container.querySelector<HTMLDialogElement>('dialog#site-menu')!
		await waitFor(() => expect(menu.open).toBe(true))
		// A pick in the menu's foot writes the menu's own entry.
		history.replaceState(history.state, '', '/page?for=agent')
		menu.querySelector<HTMLButtonElement>('button[aria-label="Close menu"]')!.click()
		await waitFor(() => expect(seen).toHaveLength(1))
		// By then the entry the pick wrote is gone, so the page writes it again.
		expect(seen).toEqual([''])
	})
})
