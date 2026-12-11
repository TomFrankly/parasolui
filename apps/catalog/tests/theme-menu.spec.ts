/**
 * ThemeMenu's picker loads apart from its button, in a production build of an app with only the
 * button (perf/entry-apps/theme.html, which imports it through the `@parasolui/ui/theme-picker`
 * barrel as an app does). The page's first load has none of it; it's fetched once the app's first
 * content has drawn and the browser is idle, or sooner when the button is pointed at or tabbed to
 * (`?later` holds the first content, so only intent fetches it). Opened before the code is in, it
 * waits for it up to the spinner delay and then shows the wait: the picker's size, its search at
 * the same place, and what's typed there carries over with its caret and any composition. If the
 * code fails, it says so; Try again, or opening it again, fetches it again.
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
const search = (page: Page) => page.getByTestId('theme-menu').locator('[data-testid="theme-picker"] input[type="search"]')
/** Holds the picker's code until the returned release. */
async function hold(page: Page) {
	let release = () => {}
	const go = new Promise<void>((r) => (release = r))
	await page.route(PICKER, async (route) => (await go, route.continue()))
	return release
}
/** Waits for the popover's open animation to end, so its boxes are where they settle. */
const settled = (page: Page) =>
	page.getByTestId('theme-menu').evaluate(async (el) => {
		const opening = document.getAnimations().filter((a) => {
			const target = (a.effect as KeyframeEffect | null)?.target
			return !!target && (target === el || target.contains(el)) && a.effect?.getComputedTiming().endTime !== Infinity
		})
		await Promise.all(opening.map((a) => a.finished))
	})

test('the page’s first load has none of the picker; it’s fetched on its own once the page has loaded and is idle', async ({ page }) => {
	const fetched = page.waitForResponse(PICKER)
	await open(page)
	await fetched
	const at = () =>
		page.evaluate(() => {
			const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
			const picker = performance.getEntriesByType('resource').find((e) => /\/theme-picker-[\w-]+\.js/.test(e.name))
			return { loaded: nav.loadEventEnd, fetchedAt: picker?.startTime ?? 0 }
		})
	await expect.poll(async () => (await at()).fetchedAt).toBeGreaterThan(0)
	const { loaded, fetchedAt } = await at()
	expect(loaded).toBeGreaterThan(0)
	expect(fetchedAt).toBeGreaterThan(loaded)
})

test('with the first content held, nothing is fetched until the button is wanted', async ({ page }) => {
	const asked: string[] = []
	page.on('request', (r) => PICKER.test(r.url()) && asked.push(r.url()))
	await open(page, '?later')
	await page.waitForTimeout(500)
	expect(asked).toEqual([])
})

test('pointed at, it fetches the picker and opens whole, on its search', async ({ page }) => {
	await open(page, '?later')
	const fetched = page.waitForResponse(PICKER)
	await page.getByTestId('theme-open').hover()
	await fetched
	await page.getByTestId('theme-open').click()
	await expect(search(page)).toBeFocused()
	expect(await waited(page)).toBe(false)
})

test('tabbed to, it fetches the picker; Enter and Space open it whole, on its search', async ({ page }) => {
	await open(page, '?later')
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

test('pressed as the picker is still on its way: it opens once it arrives, whole, never on the wait', async ({ page }) => {
	const release = await hold(page)
	await open(page, '?later')
	await page.getByTestId('theme-open').click()
	await page.waitForTimeout(100)
	await expect(page.getByTestId('theme-menu')).toHaveCount(0)
	release()
	await expect(search(page)).toBeFocused()
	expect(await waited(page)).toBe(false)
})

test('opened well before the picker is in: the wait is its size, the search at its place, and what is typed carries over with its selection', async ({ page }) => {
	const release = await hold(page)
	await open(page, '?later')
	await page.getByTestId('theme-open').click()
	const field = page.getByTestId('theme-picker-wait-search')
	await expect(field).toBeFocused()
	await settled(page)
	const menu = page.getByTestId('theme-menu')
	const before = { menu: await menu.boundingBox(), field: await menu.locator('.parasol-picker-wait-field').boundingBox() }
	// "sepia" with "pi" selected (from its end back), then the picker arrives and "XY" types over it.
	await page.keyboard.type('sepia')
	await page.keyboard.press('ArrowLeft')
	await page.keyboard.press('Shift+ArrowLeft')
	await page.keyboard.press('Shift+ArrowLeft')
	release()
	await expect(search(page)).toBeFocused()
	await expect(search(page)).toHaveValue('sepia')
	await page.keyboard.type('XY')
	await expect(search(page)).toHaveValue('seXYa')
	expect(await search(page).evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([4, 4])
	expect(await menu.boundingBox()).toEqual(before.menu)
	// The picker's search field is where the wait's was, at its size.
	expect(await menu.locator('.parasol-gallery-field').boundingBox()).toEqual(before.field)
})

test('an input method composing as the picker arrives keeps the wait until it commits, and the text isn’t doubled', async ({ page }) => {
	const release = await hold(page)
	await open(page, '?later')
	await page.getByTestId('theme-open').click()
	await expect(page.getByTestId('theme-picker-wait-search')).toBeFocused()
	const cdp = await page.context().newCDPSession(page)
	await cdp.send('Input.insertText', { text: 'に' })
	await cdp.send('Input.imeSetComposition', { text: '日', selectionStart: 1, selectionEnd: 1 })
	release()
	await page.waitForResponse(PICKER)
	await page.waitForTimeout(200)
	await expect(page.getByTestId('theme-picker-wait-search')).toBeFocused()
	await cdp.send('Input.insertText', { text: '日' })
	await expect(search(page)).toBeFocused()
	await expect(search(page)).toHaveValue('に日')
})

test('Esc on the look’s wait goes back to the themes, as the Look page does', async ({ page }) => {
	await hold(page)
	await open(page, '?later&look')
	await expect(page.getByTestId('theme-picker-wait')).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('theme-picker-wait-search')).toBeVisible()
	await expect(page.getByTestId('theme-menu')).toBeVisible()
})

test("says so when the picker doesn't load; Try again, or opening it again, fetches it again", async ({ page }) => {
	const fail = (route: Route) => route.abort('internetdisconnected')
	await page.route(PICKER, fail)
	await open(page, '?later')
	await page.getByTestId('theme-open').click()
	const alert = page.getByTestId('theme-menu').getByRole('alert')
	await expect(alert).toHaveText(/The theme picker didn't load\./)
	await page.getByTestId('theme-picker-wait-retry').click()
	await expect(alert).toHaveText(/The theme picker didn't load\./)
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('theme-menu')).toHaveCount(0)
	await page.unroute(PICKER, fail)
	await page.getByTestId('theme-open').click()
	await expect(search(page)).toBeFocused()
	await expect(alert).toHaveCount(0)
})

test('opened on the look as the page loads: the first setting takes the keyboard once the picker is in', async ({ page }) => {
	await open(page, '?look')
	await expect(page.getByTestId('theme-look')).toBeVisible()
	await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.parasol-theme-look-body'))).toBe(true)
})
