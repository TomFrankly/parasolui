/**
 * ThemeMenu's picker loads apart from its button, in a production build of an app with only the
 * button (perf/entry-apps/theme.html). Pointed at or tabbed to, the button fetches the picker, so
 * it opens whole: the first frame it shows in has the picker, never the wait. Opened before the
 * code is in, the wait is the picker's size with its search at the same place, and what's typed
 * there carries over. If the code fails, it says so, and Try again fetches it again.
 */
import { expect, test, type Page, type Route } from '@playwright/test'
import { join } from 'node:path'
import { REPO, buildApp, removeBuild, serve } from './perf/first-load'

const APPS = join(REPO, 'apps/catalog/tests/perf/entry-apps')
/** The picker's chunk, by the name Vite gives it (any hash, any retry query). */
const PICKER = /\/assets\/theme-picker-[\w-]+\.js(\?.*)?$/

let dist = ''
let server: Awaited<ReturnType<typeof serve>> | undefined
test.beforeAll(async () => {
	test.setTimeout(180_000)
	dist = await buildApp(APPS, 'theme.html')
	server = await serve(dist)
})
test.afterAll(async () => {
	await server?.close()
	if (dist) removeBuild(dist)
})

/** Opens the app, noting whether the wait ever shows. */
async function open(page: Page, query = '') {
	await page.addInitScript(() => {
		const seen = new MutationObserver(() => {
			if (document.querySelector('[data-testid="theme-picker-wait"]')) (window as unknown as { waited: boolean }).waited = true
		})
		seen.observe(document, { childList: true, subtree: true })
	})
	await page.goto(`${server!.url}theme.html${query}`)
	await expect(page.getByTestId('theme-open')).toBeVisible()
}
const waited = (page: Page) => page.evaluate(() => !!(window as unknown as { waited?: boolean }).waited)
const search = (page: Page) => page.getByTestId('theme-menu').getByRole('combobox', { name: 'Search themes' })

test('fetches nothing for the picker until the button is wanted', async ({ page }) => {
	const asked: string[] = []
	page.on('request', (r) => PICKER.test(r.url()) && asked.push(r.url()))
	await open(page)
	await page.waitForTimeout(500)
	expect(asked).toEqual([])
})

test('pointed at, it fetches the picker and opens whole, on its search', async ({ page }) => {
	await open(page)
	const fetched = page.waitForResponse(PICKER)
	await page.getByTestId('theme-open').hover()
	await fetched
	await page.getByTestId('theme-open').click()
	await expect(search(page)).toBeFocused()
	expect(await waited(page)).toBe(false)
})

test('tabbed to, it fetches the picker; Enter and Space open it whole, on its search', async ({ page }) => {
	await open(page)
	const fetched = page.waitForResponse(PICKER)
	await page.keyboard.press('Tab')
	await expect(page.getByTestId('theme-open')).toBeFocused()
	await fetched
	for (const key of ['Enter', 'Space']) {
		await page.keyboard.press(key)
		await expect(search(page)).toBeFocused()
		await page.keyboard.press('Escape')
		await expect(page.getByTestId('theme-menu')).toHaveCount(0)
		await expect(page.getByTestId('theme-open')).toBeFocused()
	}
	expect(await waited(page)).toBe(false)
})

test('opened before the picker is in: the wait is its size, the search at its place, and what is typed carries over', async ({ page }) => {
	let release = () => {}
	const go = new Promise<void>((r) => (release = r))
	await page.route(PICKER, async (route) => (await go, route.continue()))
	await open(page)
	await page.getByTestId('theme-open').click()
	const field = page.getByTestId('theme-picker-wait-search')
	await expect(field).toBeFocused()
	const menu = page.getByTestId('theme-menu')
	const before = { menu: await menu.boundingBox(), field: await field.boundingBox() }
	await page.keyboard.type('sep')
	release()
	await expect(search(page)).toBeFocused()
	await expect(search(page)).toHaveValue('sep')
	expect(await menu.boundingBox()).toEqual(before.menu)
	// The picker's search field starts where the wait's did, at its height.
	const after = await page.getByTestId('theme-menu').locator('.parasol-gallery-field').boundingBox()
	expect({ x: after?.x, y: after?.y, height: after?.height }).toEqual({ x: before.field?.x, y: before.field?.y, height: before.field?.height })
})

test("says so when the picker doesn't load, and Try again fetches it again", async ({ page }) => {
	const fail = (route: Route) => route.abort('internetdisconnected')
	await page.route(PICKER, fail)
	await open(page)
	await page.getByTestId('theme-open').click()
	await expect(page.getByTestId('theme-menu').getByRole('alert')).toHaveText(/The theme picker didn't load\./)
	await page.unroute(PICKER, fail)
	await page.getByTestId('theme-picker-wait-retry').click()
	await expect(search(page)).toBeVisible()
	await expect(page.getByTestId('theme-menu').getByRole('alert')).toHaveCount(0)
})

test('opened on the look as the page loads: the first setting takes the keyboard once the picker is in', async ({ page }) => {
	await open(page, '?look')
	await expect(page.getByTestId('theme-look')).toBeVisible()
	await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.parasol-theme-look-body'))).toBe(true)
})
