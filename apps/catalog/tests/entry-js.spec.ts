/**
 * The JS a small app on the kit downloads for each entry point on its own (perf/entry-apps): a
 * table, the same table with a row's page open, and the page editor. Each app is a production
 * build served brotli-compressed, and what it fetched is summed once the page has settled, so a
 * package that pulls in another by accident (the editor in a table's first load, a layout the view
 * doesn't show) fails here. Budgets: ENTRY_JS in perf/budgets.ts.
 */
import { expect, test, type Browser, type Page } from '@playwright/test'
import { join } from 'node:path'
import { ENTRY_JS } from './perf/budgets'
import { REPO, buildApp, fetched, kb, removeBuild, report, resources, serve, settler, throttle } from './perf/first-load'

const APPS = join(REPO, 'apps/catalog/tests/perf/entry-apps')
const isJs = (path: string) => path.endsWith('.js')

/** Builds `html`'s app, opens it in a new page, does `then` and returns the JS it fetched by the time it settles. */
async function measure(browser: Browser, html: string, then: (page: Page) => Promise<void>) {
	const dist = await buildApp(APPS, html)
	const server = await serve(dist)
	const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
	try {
		const settle = settler(await throttle(page, false))
		await page.goto(`${server.url}${html}`)
		await then(page)
		await settle(page, 1000, 30_000)
		return fetched(await resources(page), isJs)
	} finally {
		await page.close()
		await server.close()
		removeBuild(dist)
	}
}

const CASES: { entry: string; html: string; then: (page: Page) => Promise<void> }[] = [
	{
		entry: 'table',
		html: 'table.html',
		then: (page) => expect(page.locator('[data-row-id]').first()).toBeVisible(),
	},
	{
		entry: 'table with a page',
		html: 'table.html',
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
		then: (page) => expect(page.locator('.ProseMirror').first()).toBeVisible(),
	},
]

// One test, so the table lists every entry point even when one is over budget.
test('JS per entry point: each downloads no more than its budget', async ({ browser }) => {
	test.setTimeout(5 * 60_000)
	const measured: { entry: string; js: ReturnType<typeof fetched> }[] = []
	for (const c of CASES) measured.push({ entry: c.entry, js: await measure(browser, c.html, c.then) })
	report(
		'JS per entry point (production build, brotli)',
		['Entry point', 'JS fetched', 'Budget', 'Unpacked', 'Files'],
		measured.map(({ entry, js }) => [entry, kb(js.bytes), kb(ENTRY_JS[entry] * 1024), kb(js.raw), String(js.files)]),
	)
	for (const { entry, js } of measured) expect.soft(js.bytes / 1024, `${entry}: JS fetched (KB, brotli)`).toBeLessThanOrEqual(ENTRY_JS[entry])
})
