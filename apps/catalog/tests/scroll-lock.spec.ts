// Opening an overlay never moves the page under it, on a document that scrolls (a marketing or docs
// page) with a classic scrollbar that takes width. Bits UI locks scrolling while a menu, picker or
// dialog is open; the kit keeps the scrollbar and holds the page at its offset while it does
// (scroll-gutter.ts), so the viewport keeps its width, nothing placed against it slides sideways,
// nothing moves up or down, and the page is where it was after.
//
// The viewport's width is read from a fixed `left: 0; right: 0` bar, not
// `documentElement.clientWidth`: with the root's overflow hidden, Chromium reports the window's
// full width there whatever is laid out.
//
// The catalog is an app shell (html and body don't scroll), so each example is turned into a
// scrolling page: the shell's overflow is let go and a spacer makes the document taller than the
// window. A fixed full-width bar and a fixed corner button stand for a page's header and help button,
// and a sticky bar for a site's sticky header, which stays at the top of the window while it's open.
//
// The catalog's shell stays mounted while the page is let go, so its dialogs (Dialog, Sheet, the
// command palette) leave Bits UI's body lock off as they do under any full-window shell
// (root-hold.ts): for them this checks that nothing moves without it.

import { expect, test, type Page } from '@playwright/test'

// Headless Chromium hides scrollbars; without that flag it draws classic ones that take width.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

type Open = (page: Page) => Promise<void>
const click = (name: string | RegExp, role: 'button' | 'combobox' = 'button'): Open => async (page) => {
	await page.getByTestId('solo').getByRole(role, { name }).first().click()
}

const OVERLAYS: { kind: string; entry: string; open: Open; shown: string }[] = [
	{ kind: 'DropdownMenu', entry: 'part:dropdownmenu', open: click('Export'), shown: '[role="menu"]' },
	{ kind: 'ContextMenu', entry: 'part:contextmenu', open: async (page) => page.locator('[data-slot="context-menu-trigger"]').first().click({ button: 'right' }), shown: '[role="menu"]' },
	{ kind: 'Select', entry: 'part:select', open: click('Status', 'combobox'), shown: '[role="listbox"]' },
	{ kind: 'Combobox', entry: 'part:combobox', open: click(/^Owner/), shown: '[role="listbox"], [role="dialog"]' },
	{ kind: 'Popover', entry: 'part:popover', open: click('View options'), shown: '[role="dialog"]' },
	{ kind: 'Date picker', entry: 'part:datepicker', open: click(/^Due date/), shown: '[role="dialog"], [role="application"]' },
	{ kind: 'Dialog', entry: 'part:dialog', open: click('Rename flow'), shown: '[role="dialog"]' },
	{ kind: 'Sheet', entry: 'part:sheet', open: click('Open the sheet'), shown: '[role="dialog"]' },
	{ kind: 'Command palette', entry: 'part:commandpalette', open: click('Open the demo palette'), shown: '.parasol-palette' },
]

/** Lets the catalog's shell scroll like a document, and pins a bar to the viewport's right edge. */
async function makeScrollingPage(page: Page) {
	await page.evaluate(() => {
		const style = document.createElement('style')
		// More specific than the shell's `html, body` rule, and not `!important`, so Bits' inline
		// `overflow: hidden` on <body> still wins while it locks.
		style.textContent = ':root:root, html > body { height: auto; overflow: visible; }'
		document.head.append(style)
		// The catalog's desktop shell also locks both inline.
		for (const el of [document.documentElement, document.body]) for (const prop of ['overflow', 'height']) el.style.removeProperty(prop)
		const spacer = document.createElement('div')
		spacer.style.cssText = 'height: 3000px'
		spacer.dataset.scrollLockProbe = 'spacer'
		document.body.append(spacer)
		const bar = document.createElement('div')
		bar.style.cssText = 'position: fixed; top: 0; left: 0; right: 0; height: 8px; pointer-events: none'
		bar.dataset.scrollLockProbe = 'bar'
		document.body.append(bar)
		const sticky = document.createElement('div')
		sticky.style.cssText = 'position: sticky; top: 0; height: 8px; pointer-events: none'
		sticky.dataset.scrollLockProbe = 'sticky'
		document.body.prepend(sticky)
		const corner = document.createElement('div')
		corner.style.cssText = 'position: fixed; bottom: 0; right: 16px; width: 40px; height: 40px; pointer-events: none'
		corner.dataset.scrollLockProbe = 'corner'
		document.body.append(corner)
	})
}

/** The viewport's width, a fixed corner button's left edge, a sticky bar's top, every element's left edge on the page, and the example's top. */
function measure(page: Page) {
	return page.evaluate(() => {
		const lefts: number[] = []
		for (const el of document.querySelectorAll('[data-testid="solo"] *, [data-scroll-lock-probe]')) lefts.push(Math.round(el.getBoundingClientRect().left * 10) / 10)
		const probe = (name: string) => document.querySelector(`[data-scroll-lock-probe="${name}"]`)!.getBoundingClientRect()
		const top = Math.round(document.querySelector('[data-testid="solo"]')!.getBoundingClientRect().top * 10) / 10
		return { width: probe('bar').width, corner: probe('corner').left, sticky: probe('sticky').top, lefts, top }
	})
}

for (const overlay of OVERLAYS) {
	test(`opening a ${overlay.kind} keeps the page still`, async ({ page }) => {
		await page.goto(`/#/solo/${overlay.entry}`)
		await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', overlay.entry)
		await page.getByTestId('solo').locator('button, [role="combobox"]').first().waitFor()
		await makeScrollingPage(page)
		// Scrolled a little, so holding the page has an offset to keep and give back.
		await page.evaluate(() => scrollTo({ top: 24, behavior: 'instant' }))
		const before = await measure(page)
		// The page scrolls with a scrollbar that takes width, or the check proves nothing.
		expect(before.width).toBeLessThan(1280)

		await overlay.open(page)
		await expect(page.locator(overlay.shown).first()).toBeVisible()
		// Bits applies its lock an effect after the overlay mounts, and the pointer-events part a tick later.
		await page.waitForTimeout(100)
		const open = await measure(page)
		expect(open.width, 'the viewport keeps its width').toBe(before.width)
		expect(open.corner, 'a button fixed to the right corner stays put').toBe(before.corner)
		expect(before.sticky, 'the sticky bar sticks to the top').toBe(0)
		expect(open.sticky, 'a sticky header stays at the top of the window').toBe(0)
		expect(open.lefts, 'no element on the page moves sideways').toEqual(before.lefts)
		expect(open.top, 'the page stays at its scroll offset').toBe(before.top)

		await page.keyboard.press('Escape')
		await expect(page.locator(overlay.shown)).toHaveCount(0)
		// Bits takes its lock off a moment after the overlay closes.
		await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('')
		expect(await measure(page)).toEqual(before)
		expect(await page.evaluate(() => scrollY), 'the page is where it was').toBe(24)
		expect(await page.evaluate(() => [document.documentElement.style.overflowY, document.body.style.position]), 'the hold is handed back').toEqual(['', ''])
	})
}
