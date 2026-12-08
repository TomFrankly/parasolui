import { expect, test } from '@playwright/test'
import { doubleLines } from '../../../packages/checks/src/pane-lines.mjs'
import { appPages } from './app-pages'

/**
 * Design rule 106: where two panes meet there is one line, not two. Every paned page of the
 * catalog, and a Sidebar inside a SplitPane (the sidebar leaves its own edge to the divider).
 */
const PAGES = [
	...(appPages.paneLines ?? []),
	['a part beside the list', '/#/part/button'],
	['a foundation page', '/#/colour'],
	['the data views', '/#/views'],
] as const

for (const [name, url] of PAGES) {
	test(`one line where panes meet: ${name}`, async ({ page }) => {
		await page.setViewportSize({ width: 1500, height: 900 })
		await page.goto(url)
		await page.locator('.parasol-sidebar-head').first().waitFor()
		await page.waitForLoadState('networkidle')
		expect(await doubleLines(page)).toEqual([])
	})
}

test('one line where panes meet: a Sidebar in a SplitPane', async ({ page }) => {
	await page.goto('/#/solo/part:splitpane')
	await page.locator('.parasol-split .parasol-sidebar').waitFor()
	expect(await doubleLines(page, { root: '.parasol-split' })).toEqual([])
})

test('the check finds two lines side by side', async ({ page }) => {
	await page.goto('/#/solo/part:splitpane')
	await page.locator('.parasol-split .parasol-sidebar').waitFor()
	// What Bifocal did: the pane after the divider draws its own edge too.
	await page.locator('.parasol-split-end').evaluate((el) => (el.style.boxShadow = 'inset 1px 0 0 red'))
	const found = await doubleLines(page, { root: '.parasol-split' })
	expect(found.join('\n')).toMatch(/vertical lines of .*parasol-split/)
})
