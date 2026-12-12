import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import SiteHeader from './SiteHeader.svelte'

const links = [
	{ label: 'Demo', href: '/demo/' },
	{ label: 'Docs', href: '/docs/', current: true },
	{ label: 'Catalog', href: '/catalog/' },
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
		expect([...nav.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Demo', 'Docs', 'Catalog'])
		expect(nav.querySelector('[aria-current="page"]')).toHaveTextContent('Docs')
		expect(header.querySelector('a[aria-label="Parasol UI on GitHub"]')).toHaveAttribute('href', 'https://github.com/x/y')
	})

	it('puts extra in the row and in the menu, and lists the sections in the menu', () => {
		const { container } = render(SiteHeader, { home: '/', logo: '/f.svg', links, sections, extra, repo: 'https://github.com/x/y' })
		expect(container.querySelector('.parasol-site-extra [data-place="header"]')).toBeInTheDocument()
		const menu = container.querySelector('dialog')!
		expect(menu.querySelector('[data-place="menu"]')).toBeInTheDocument()
		const rows = [...menu.querySelectorAll('nav[aria-label="Site"] a')].map((a) => a.textContent?.trim())
		expect(rows).toEqual(['Demo', 'Docs', 'Catalog', 'GitHub'])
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
