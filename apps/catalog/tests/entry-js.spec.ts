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
import { readFileSync, readdirSync } from 'node:fs'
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
	const server = await serve(dist, undefined, { smallest: true })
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

/**
 * Two things in the built table and rows apps that once cost a slow CPU 70 to 130 ms right after
 * the rows were in, each checked here as nothing times them by itself:
 * - a stylesheet that loads after the page has drawn declares no cascade layer: one that does makes
 *   Chromium rebuild the cascade and restyle every element on the page (the dialogs' and drawer's
 *   stylesheets, which declare layers, ship with the first stylesheet for this; ViewHost);
 * - the chunk that holds ProseMirror's model stays small: the model reads an Error's stack as it
 *   starts, and the browser then re-reads the whole chunk it's in for the stack's positions
 *   (page-editor.ts loads it first, in a chunk of its own).
 */
test('no late stylesheet declares a cascade layer, and ProseMirror\'s model has a small chunk of its own', async () => {
	test.setTimeout(5 * 60_000)
	for (const html of ['table.html', 'rows.html']) {
		const dist = await buildApp(APPS, html)
		try {
			const page = readFileSync(join(dist, html), 'utf8')
			const assets = readdirSync(join(dist, 'assets'))
			const late = assets.filter((f) => f.endsWith('.css') && !page.includes(`assets/${f}`))
			expect(late.length, `${html}: no stylesheet loads later (the dialogs' are among them)`).toBeGreaterThan(0)
			for (const f of late) expect(readFileSync(join(dist, 'assets', f), 'utf8'), `${html}: ${f} loads after the page draws`).not.toMatch(/@layer\b/)
			const model = assets.filter((f) => f.endsWith('.js') && readFileSync(join(dist, 'assets', f), 'utf8').includes('new Error("/")'))
			expect(model, `${html}: the chunks with ProseMirror's stack read`).toHaveLength(1)
			const size = readFileSync(join(dist, 'assets', model[0])).length / 1024
			expect(size, `${html}: ${model[0]} (KB, unpacked), which the browser re-reads as the model starts`).toBeLessThan(100)
		} finally {
			removeBuild(dist)
		}
	}
})
