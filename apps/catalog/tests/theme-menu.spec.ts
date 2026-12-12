/**
 * ThemeMenu's picker loads apart from its button, in a production build of an app with only the
 * button (perf/entry-apps/theme.html, which imports it through the `@parasolui/ui/theme-picker`
 * barrel as an app does). The page's first load has none of it; it's fetched once the app's first
 * content has drawn and the browser is idle, or sooner when the button is pointed at or tabbed to
 * (`?later` holds the first content, so only intent fetches it). Opened before the code is in, it
 * waits for it up to the spinner delay and then shows the wait: the picker's size, its search at
 * the same place, and what's typed there carries over with its caret and any composition. If the
 * code fails, it says so; Try again, or opening it again, fetches it again. While it waits, the
 * menu is open as it would be with the picker there: its button says so, and Esc, a press, Tab or
 * typing end where they would (`?others` adds a control and a second menu to press).
 */
import { expect, test, type Page, type Route } from '@playwright/test'
import { readdirSync, readFileSync } from 'node:fs'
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
	await expect(page.getByTestId('theme-open').first()).toBeVisible()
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

test('Switch, Badge and SettingRow, which the picker shares with what an app loads next, stay in the first load', async () => {
	const assets = join(dist, 'assets')
	const html = readFileSync(join(dist, 'theme.html'), 'utf8')
	const entry = /assets\/([\w-]+\.js)/.exec(html)![1]
	const js = readdirSync(assets).filter((f) => f.endsWith('.js'))
	expect(js.filter((f) => /^(switch|badge|SettingRow)-/.test(f))).toEqual([])
	// Each one's own markup, as the minified build has it: in the entry, and in no chunk loaded later.
	const marks = ['"data-slot":"switch"', '"data-slot":"badge"', 'parasol-setting-label']
	const has = (f: string) => {
		const text = readFileSync(join(assets, f), 'utf8')
		return marks.filter((mark) => text.includes(mark))
	}
	expect(has(entry), `in the entry, ${entry}`).toEqual(marks)
	for (const f of js.filter((f) => f !== entry)) expect(has(f), `in ${f}`).toEqual([])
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

/**
 * Pressed while the picker is on its way, the menu is open, as it would be with the picker already
 * there: each of these, 100ms into the wait, ends where it does then (measured on a build with the
 * picker in its first load), whatever arrives after. The page's clock stands still from the press
 * until the picker is drawn, so the code arrives before the spinner delay however slow the runner
 * is: the wait drawn instead drops the held Tabs, as it should, and that's another test's case.
 */
type End = { open: boolean[]; focus: string; search?: string; elsewhere?: number }
const ACTIONS: [string, (page: Page) => Promise<unknown>, End, 'pointer' | 'Enter' | 'Space'][] = [
	['Esc closes it, focus on its button', (p) => p.keyboard.press('Escape'), { open: [false, false], focus: 'button 0' }, 'pointer'],
	['a press on nothing closes it, focus on its button', (p) => p.mouse.click(700, 500), { open: [false, false], focus: 'button 0' }, 'pointer'],
	['a press on another control only closes it', (p) => p.getByTestId('elsewhere').click(), { open: [false, false], focus: 'button 0', elsewhere: 0 }, 'pointer'],
	['a press on another popover’s button only closes it', (p) => p.getByTestId('theme-open').nth(1).click(), { open: [false, false], focus: 'button 0' }, 'pointer'],
	['a second press closes it', (p) => p.getByTestId('theme-open').first().click(), { open: [false, false], focus: 'button 0' }, 'pointer'],
	['the pointer leaving keeps it', (p) => p.mouse.move(700, 500), { open: [true, false], focus: 'search', search: '' }, 'pointer'],
	['Tab moves on inside it', (p) => p.keyboard.press('Tab'), { open: [true, false], focus: 'menu button' }, 'pointer'],
	['Shift-Tab moves back inside it', (p) => p.keyboard.press('Shift+Tab'), { open: [true, false], focus: 'menu button' }, 'pointer'],
	['typing goes to its search', (p) => p.keyboard.type('sep'), { open: [true, false], focus: 'search', search: 'sep' }, 'pointer'],
	['a second Enter closes it, focus on its button', (p) => p.keyboard.press('Enter'), { open: [false, false], focus: 'button 0' }, 'Enter'],
	['a second Space types a space in its search', (p) => p.keyboard.press('Space'), { open: [true, false], focus: 'search', search: ' ' }, 'Space'],
]
for (const [name, act, end, by] of ACTIONS) {
	test(`pressed while on its way: ${name}, as with the picker there`, async ({ page }) => {
		const release = await hold(page)
		await page.clock.install()
		await open(page, '?later&others')
		await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
		const button = page.getByTestId('theme-open').first()
		if (by === 'pointer') await button.click()
		else await (await button.focus(), page.keyboard.press(by))
		await page.clock.runFor(100)
		// Still waiting (no popover yet), and already open: read once, not retried.
		const waiting = await button.evaluate((el) => [el.getAttribute('aria-expanded'), el.getAttribute('data-state'), document.querySelectorAll('[data-testid="theme-menu"]').length])
		expect(waiting).toEqual(['true', 'open', 0])
		await act(page)
		await page.clock.runFor(100)
		const arrived = page.waitForResponse(PICKER)
		release()
		await arrived
		// Still open: drawn whole, then the clock runs again for the popover's own first focus.
		if (end.open[0]) await expect(page.getByTestId('theme-menu')).toHaveCount(1)
		await page.clock.resume()
		await page.waitForTimeout(600)
		const now = await page.evaluate(() => {
			const buttons = [...document.querySelectorAll('[data-testid="theme-open"]')]
			const menu = document.querySelector('[data-testid="theme-menu"]')
			const at = document.activeElement
			const search = menu?.querySelector<HTMLInputElement>('input[type="search"]')
			return {
				open: buttons.map((b) => b.getAttribute('aria-expanded') === 'true' && b.getAttribute('data-state') === 'open'),
				menus: document.querySelectorAll('[data-testid="theme-menu"]').length,
				focus: buttons.includes(at!) ? `button ${buttons.indexOf(at!)}` : at === search ? 'search' : menu?.contains(at) ? `menu ${at!.tagName.toLowerCase()}` : String(at?.tagName),
				search: search?.value,
				elsewhere: Number(document.querySelector<HTMLElement>('[data-testid="elsewhere"]')!.dataset.presses),
			}
		})
		expect(now.open).toEqual(end.open)
		expect(now.menus).toBe(end.open.filter(Boolean).length)
		expect(now.focus).toBe(end.focus)
		if ('search' in end) expect(now.search).toBe(end.search)
		if ('elsewhere' in end) expect(now.elsewhere).toBe(end.elsewhere)
	})
}

/** Where things stand: whether the outer layer and the Theme menu are open, and where focus is. */
const where = (page: Page) =>
	page.evaluate(() => {
		const at = document.activeElement as HTMLElement | null
		const menu = document.querySelector('[data-testid="theme-menu"]')
		return {
			outer: !!document.querySelector('[data-testid="outer"]'),
			menu: !!menu,
			focus: at?.dataset.testid ?? (menu?.contains(at) ? `menu ${at!.tagName.toLowerCase()}` : String(at?.tagName)),
		}
	})

// Inside a dialog, a popover or a menu, Esc or a press while the picker is on its way stays with the
// Theme menu, as it does once the picker is in: the layer it sits in stays open.
for (const kind of ['dialog', 'popover', 'menu'] as const) {
	for (const [name, act] of [
		['Esc', (p: Page) => p.keyboard.press('Escape')],
		// Its corner: the Theme menu's popover opens below its button and may cover the rest.
		['a press on something else inside it', (p: Page) => p.getByTestId('outer').click({ position: { x: 3, y: 3 }, force: true })],
	] as const) {
		test(`inside a ${kind}, ${name} while the picker is on its way closes only the Theme menu, as once it is in`, async ({ page }) => {
			const ends: unknown[] = []
			for (const held of [false, true]) {
				const release = held ? await hold(page) : () => {}
				await page.goto(`${server!.url}theme.html?in=${kind}${held ? '&later' : ''}`)
				// The menu is drawn with the layer: loaded, its picker is fetched once it's there.
				const fetched = held ? null : page.waitForResponse(PICKER)
				await page.getByTestId('outer-open').click()
				await fetched
				await page.waitForTimeout(held ? 0 : 200)
				await page.getByTestId('theme-open').click()
				if (!held) await expect(search(page)).toBeFocused()
				else expect(await page.getByTestId('theme-menu').count()).toBe(0)
				await page.waitForTimeout(100)
				await act(page)
				await page.waitForTimeout(100)
				release()
				await page.waitForTimeout(held ? 600 : 300)
				ends.push(await where(page))
				await page.unrouteAll()
			}
			expect(ends[0]).toMatchObject({ outer: true, menu: false })
			expect(ends[1]).toEqual(ends[0])
		})
	}
}

test('a Tab held for the picker is dropped when the wait is drawn first: focus stays on the search', async ({ page }) => {
	const release = await hold(page)
	await open(page, '?later')
	await page.getByTestId('theme-open').click()
	await page.waitForTimeout(100)
	await page.keyboard.press('Tab')
	await expect(page.getByTestId('theme-picker-wait-search')).toBeFocused()
	await page.waitForTimeout(200)
	release()
	await expect(search(page)).toBeFocused()
	await page.waitForTimeout(300)
	await expect(search(page)).toBeFocused()
})

test('a Tab held for the picker is dropped when it fails: after Try again, focus is where it is without the Tab', async ({ page }) => {
	const ends: unknown[] = []
	for (const tab of [false, true]) {
		let fail = true
		await page.route(PICKER, async (route) => (fail ? (await new Promise((r) => setTimeout(r, 150)), route.abort('internetdisconnected')) : route.continue()))
		await open(page, '?later')
		await page.getByTestId('theme-open').click()
		await page.waitForTimeout(100)
		if (tab) await page.keyboard.press('Tab')
		await expect(page.getByTestId('theme-menu').getByRole('alert')).toBeVisible()
		fail = false
		await page.getByTestId('theme-picker-wait-retry').click()
		await expect(page.getByTestId('theme-picker')).toBeVisible()
		await page.waitForTimeout(300)
		ends.push(await where(page))
		await page.unrouteAll()
	}
	expect(ends[1]).toEqual(ends[0])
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
