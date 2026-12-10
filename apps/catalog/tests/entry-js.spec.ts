/**
 * The JS a small app on the kit downloads for each entry point on its own (perf/entry-apps): a
 * table, the same table with a row's page open, and the page editor. Each app is a production
 * build served brotli-compressed. Two sums: what it fetched by the frame that first shows its
 * result (the rows, the page's text), which is what the person waits for, and what it fetched in
 * all once the page has settled, which adds what loads later while the browser is idle (the
 * editor, the menus and dialogs). A package that pulls another into the first load by accident
 * (the editor in a table's, a layout the view doesn't show) fails the first; one that adds to what
 * loads later fails the second. Budgets: ENTRY_JS in perf/budgets.ts.
 */
import { expect, test, type Browser, type Page } from '@playwright/test'
import { join } from 'node:path'
import { ENTRY_JS } from './perf/budgets'
import { REPO, buildApp, fetched, kb, removeBuild, report, resources, serve, settler, throttle } from './perf/first-load'

const APPS = join(REPO, 'apps/catalog/tests/perf/entry-apps')
const isJs = (path: string) => path.endsWith('.js')

/** Runs in the page before its own scripts: the time of the frame that first shows `selector`. */
function probe(selector: string) {
	const at = { shown: 0 }
	;(window as any).__entry = at
	const seen = new MutationObserver(() => {
		if (!document.querySelector(selector)) return
		seen.disconnect()
		requestAnimationFrame(() => setTimeout(() => (at.shown = performance.now()), 0))
	})
	seen.observe(document, { childList: true, subtree: true })
}

type Case = { entry: string; html: string; shows: string; then: (page: Page) => Promise<void> }

/** Builds the case's app, opens it in a new page, does `then` and returns the JS fetched by the time `shows` first showed, and by the time the page settled. */
async function measure(browser: Browser, { html, shows, then }: Case) {
	const dist = await buildApp(APPS, html)
	const server = await serve(dist)
	const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
	try {
		await page.addInitScript(probe, shows)
		const settle = settler(await throttle(page, false))
		await page.goto(`${server.url}${html}`)
		await then(page)
		await page.waitForFunction(() => (window as any).__entry.shown > 0)
		await settle(page, 1000, 30_000)
		const shown: number = await page.evaluate(() => (window as any).__entry.shown)
		const entries = await resources(page)
		return { first: fetched(entries, isJs, shown), all: fetched(entries, isJs) }
	} finally {
		await page.close()
		await server.close()
		removeBuild(dist)
	}
}

const CASES: Case[] = [
	{
		entry: 'table',
		html: 'table.html',
		shows: '[data-row-id]',
		then: (page) => expect(page.locator('[data-row-id]').first()).toBeVisible(),
	},
	{
		entry: 'table with a page',
		html: 'table.html',
		shows: '.ProseMirror',
		then: async (page) => {
			await expect(page.locator('[data-row-id]').first()).toBeVisible()
			await page.keyboard.press('ArrowDown')
			await page.keyboard.press('ControlOrMeta+Enter')
			await expect(page.locator('.ProseMirror').first()).toBeVisible()
		},
	},
	{
		entry: 'editor',
		html: 'editor.html',
		shows: '.ProseMirror',
		then: (page) => expect(page.locator('.ProseMirror').first()).toBeVisible(),
	},
]

// One test, so the table lists every entry point even when one is over budget.
test('JS per entry point: each downloads no more than its budget', async ({ browser }) => {
	test.setTimeout(5 * 60_000)
	const measured: { entry: string; js: Awaited<ReturnType<typeof measure>> }[] = []
	for (const c of CASES) measured.push({ entry: c.entry, js: await measure(browser, c) })
	report(
		'JS per entry point (production build, brotli)',
		['Entry point', 'JS before it shows', 'Budget', 'JS once settled', 'Budget', 'Unpacked (settled)', 'Files (first, settled)'],
		measured.map(({ entry, js }) => [entry, kb(js.first.bytes), kb(ENTRY_JS[entry].first * 1024), kb(js.all.bytes), kb(ENTRY_JS[entry].settled * 1024), kb(js.all.raw), `${js.first.files}, ${js.all.files}`]),
	)
	for (const { entry, js } of measured) {
		expect.soft(js.first.bytes / 1024, `${entry}: JS before it shows (KB, brotli)`).toBeLessThanOrEqual(ENTRY_JS[entry].first)
		expect.soft(js.all.bytes / 1024, `${entry}: JS once settled (KB, brotli)`).toBeLessThanOrEqual(ENTRY_JS[entry].settled)
	}
})
