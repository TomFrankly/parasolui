/**
 * What a view loads after its rows (its menus and dialogs, toolbar panels, row pages, the CSV
 * import's checks), held back or failing, in a production build of the table entry app
 * (perf/entry-apps). Held: the control asked for shows a placeholder of its size, then itself.
 * Failed: it says so, with Try again, and Try again really fetches the code again once the network
 * is back (a browser keeps a failed module, so it goes to a fresh address). A file gone after a
 * deploy (404) asks for a reload instead.
 */
import { expect, test, type Page, type Route } from '@playwright/test'
import { join } from 'node:path'
import { REPO, buildApp, removeBuild, serve } from './perf/first-load'

const APPS = join(REPO, 'apps/catalog/tests/perf/entry-apps')
/** A lazy chunk's file, by the name Vite gives it (any hash, any retry query). */
const chunk = (name: string) => new RegExp(`/assets/${name}-[\\w-]+\\.js(\\?.*)?$`)

let dist = ''
let server: Awaited<ReturnType<typeof serve>> | undefined
test.beforeAll(async () => {
	test.setTimeout(180_000)
	dist = await buildApp(APPS, 'table.html')
	server = await serve(dist)
})
test.afterAll(async () => {
	await server?.close()
	if (dist) removeBuild(dist)
})

/** Opens the app with `name`'s chunk failing (aborted, or a 404), until the returned `restore`. */
async function failing(page: Page, name: string, how: 'abort' | 404 = 'abort', query = '') {
	const errors: string[] = []
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
	const fail = (route: Route) => (how === 'abort' ? route.abort('internetdisconnected') : route.fulfill({ status: 404, body: '' }))
	await page.route(chunk(name), fail)
	await page.goto(`${server!.url}table.html${query}`)
	await expect(page.locator('[data-row-id]').first()).toBeVisible()
	return { errors, restore: () => page.unroute(chunk(name), fail) }
}

/** Opens the app with `name`'s chunk held until the returned `release`. */
async function held(page: Page, name: string, query = '') {
	let release = () => {}
	const go = new Promise<void>((r) => (release = r))
	await page.route(chunk(name), async (route) => (await go, route.continue()))
	await page.goto(`${server!.url}table.html${query}`)
	await expect(page.locator('[data-row-id]').first()).toBeVisible()
	return release
}

/** Opens the Sort panel (the app without its filter bar, so Sort is a panel and not a picker). */
async function openSort(page: Page) {
	await page.getByTestId('panel-sort').click()
	return page.getByTestId('panel-sort-content')
}

test.describe('later parts', () => {
	test('a panel opened while its code is held shows a placeholder, then the panel', async ({ page }) => {
		const release = await held(page, 'panels', '?panels')
		const content = await openSort(page)
		const wait = content.getByTestId('panel-wait')
		await expect(wait).toBeVisible()
		const still = () => expect.poll(() => content.evaluate((el) => el.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0)
		await still()
		const box = await content.boundingBox()
		await expect(wait).toHaveAttribute('role', 'status')
		await expect(wait).toHaveAccessibleName('Sort, loading')
		release()
		await expect(wait).toHaveCount(0)
		await expect(content.getByTestId('sort-panel')).toBeVisible()
		// The popover kept its place: it opened at the panel's least height and grew from its top, if at all.
		await still()
		const after = await content.boundingBox()
		expect(after!.x).toBeCloseTo(box!.x, 0)
		expect(after!.y).toBeCloseTo(box!.y, 0)
	})

	test('a panel whose code failed says so, and Try again loads it once the network is back', async ({ page }) => {
		const { restore } = await failing(page, 'panels', 'abort', '?panels')
		const content = await openSort(page)
		const failed = content.getByTestId('load-failed')
		await expect(failed).toContainText("This panel didn't load.")
		await expect(failed).toHaveAttribute('role', 'alert')
		await restore()
		await failed.getByRole('button', { name: 'Try again' }).click()
		await expect(content.getByTestId('panel-wait')).toHaveCount(0)
		await expect(content.getByTestId('sort-panel')).toBeVisible()
	})

	test('a file gone after a deploy (404) asks for a reload', async ({ page }) => {
		await failing(page, 'panels', 404, '?panels')
		const content = await openSort(page)
		await expect(content.getByTestId('load-reload')).toBeVisible()
	})

	test('the settings panel says so too', async ({ page }) => {
		const { restore } = await failing(page, 'panels')
		await page.getByRole('button', { name: /Settings/ }).first().click()
		await expect(page.getByTestId('settings-wait').getByTestId('load-failed')).toContainText("The view's settings didn't load.")
		await restore()
		await page.getByTestId('settings-wait').getByRole('button', { name: 'Try again' }).click()
		await expect(page.getByTestId('settings-panel')).toBeVisible()
	})

	test('a right-click menu whose code failed leaves nothing open, says so, and opens on Try again', async ({ page }) => {
		const { restore } = await failing(page, 'host-dialogs')
		await page.locator('[data-row-id]').first().click({ button: 'right' })
		const toast = page.getByText("The view's menus and dialogs didn't load").first()
		await expect(toast).toBeVisible()
		await expect(page.getByTestId('context-menu')).toHaveCount(0)
		await restore()
		await page.getByRole('button', { name: 'Try again' }).click()
		await expect(page.getByTestId('context-menu')).toBeVisible()
	})

	test('a row page held is the page’s frame: labeled, focused, and Escape closes it', async ({ page }) => {
		const release = await held(page, 'row-pages')
		await page.keyboard.press('ArrowDown')
		await page.keyboard.press('ControlOrMeta+Enter')
		const wait = page.getByTestId('page-wait')
		await expect(wait).toBeVisible()
		await expect(wait).toHaveAccessibleName('Row 1, loading')
		// The page covers the view, so it takes the focus, as the page itself does.
		await expect(wait).toBeFocused()
		await page.keyboard.press('Escape')
		await expect(wait).toHaveCount(0)
		// Escape gave focus back to the view, on the row: ⌘↵ opens it again.
		await expect(page.getByRole('grid')).toBeFocused()
		await page.keyboard.press('ControlOrMeta+Enter')
		await expect(wait).toBeVisible()
		await wait.getByTestId('page-close').click()
		await expect(wait).toHaveCount(0)
		release()
	})

	test('a row page whose code failed says so, and Try again opens the page', async ({ page }) => {
		const { restore } = await failing(page, 'row-pages')
		await page.keyboard.press('ArrowDown')
		await page.keyboard.press('ControlOrMeta+Enter')
		const wait = page.getByTestId('page-wait')
		await expect(wait.getByTestId('load-failed')).toContainText("This page didn't load.")
		await restore()
		await wait.getByRole('button', { name: 'Try again' }).click()
		await expect(page.getByTestId('page-wait')).toHaveCount(0)
		await expect(page.locator('[data-dv-page]').first()).toBeVisible()
	})

	test('a CSV picked while the import’s checks fail is kept, and Try again imports it', async ({ page }) => {
		const { restore } = await failing(page, 'take')
		await page.getByTestId('csv-file').setInputFiles({ name: 'more.csv', mimeType: 'text/csv', buffer: Buffer.from('Name,Count\nImported row,7\n') })
		await expect(page.getByText("more.csv wasn't imported").first()).toBeVisible()
		await restore()
		await page.getByRole('button', { name: 'Try again' }).click()
		await expect(page.getByText(/^Imported /).first()).toBeVisible()
	})
})
