import { expect, test, type Page } from '@playwright/test'
import { STARTER, framesUntilSettled, type Frame } from './views-helpers'

const SURFACE = { side: '[data-testid="item-page"]', center: '[data-testid="center-peek"]', page: '.dv-full' } as const
type OpenIn = keyof typeof SURFACE

/** The starter gallery, opening its pages in `openIn`. */
async function gallery(page: Page, openIn: OpenIn) {
	await page.route('**/__catalog/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.clear())
	await page.reload()
	await page.locator('.parasol-desktop').getByText(STARTER.Gallery, { exact: true }).first().click()
	await page.getByTestId('settings-toggle').click()
	await page.getByTestId('settings-layout').click()
	await page.getByTestId('layout-open-in').click()
	await page.getByTestId(`layout-open-in-${openIn}`).click()
	await page.getByTestId('settings-toggle').click()
}

const card = (page: Page, row = 'f1') => page.locator(`[data-testid="card"][data-row-id="${row}"]`)

/** Escape closes a page once focus is out of its title (the first Escape only leaves the title). */
async function escape(page: Page) {
	await page.getByTestId('page-title').blur()
	await page.keyboard.press('Escape')
}

/** The frames from the first one that shows the page: each shows it whole, as the settled one does. */
function drawnOnce(frames: Frame[]) {
	const shown = frames.slice(frames.findIndex((f) => f.box))
	const settled = frames.at(-1)!
	for (const f of shown) {
		expect(f, 'the page is drawn once, whole, from its first frame').toMatchObject({ node: settled.node, drawn: settled.drawn, opacity: 1, transition: false })
		expect(f.box?.slice(2), 'its size never changes').toEqual(settled.box?.slice(2))
	}
	return shown
}

for (const openIn of Object.keys(SURFACE) as OpenIn[]) {
	const surface = SURFACE[openIn]
	test(`a page opened in ${openIn} is drawn once as it opens`, async ({ page }) => {
		await gallery(page, openIn)
		// A page opened before the editor's code is in (it loads with the view) gets its text late.
		await card(page, 'f2').click()
		await expect(page.getByTestId('page-editor')).toBeVisible()
		await escape(page)
		await expect(page.locator(surface)).toHaveCount(0)
		const opening = await framesUntilSettled(page, surface, () => card(page).click())
		const shown = drawnOnce(opening.filter((f) => f.after))
		const settled = opening.at(-1)!
		if (openIn === 'side') {
			expect(new Set(shown.map((f) => f.box?.[0])).size, 'the side peek slides in').toBeGreaterThan(1)
			return
		}
		expect(opening.find((f) => f.after)?.box, 'it opens on the first frame, in its final box').toEqual(settled.box)
		const closing = await framesUntilSettled(page, surface, () => escape(page))
		expect(closing.find((f) => f.after)?.box, 'it closes on the first frame').toBeNull()
	})
}

/** Ways to close a page that should all put focus back in the view it was opened from. */
const closings: [string, OpenIn, (page: Page) => Promise<unknown>][] = [
	['side peek, Escape', 'side', escape],
	['full page, Escape', 'page', escape],
	['center peek, Escape', 'center', escape],
	[
		'center peek, a click outside',
		'center',
		async (page) => {
			const peek = (await page.locator(SURFACE.center).boundingBox())!
			await page.mouse.click(peek.x / 2, peek.y + peek.height / 2)
		},
	],
	[
		'center peek, after a trip to full page and back',
		'center',
		async (page) => {
			await page.getByTestId('page-mode').click()
			await expect(page.locator(SURFACE.page)).toBeVisible()
			await page.getByTestId('page-mode').click()
			await expect(page.locator(SURFACE.center)).toBeVisible()
			await escape(page)
		},
	],
]

for (const [how, openIn, close] of closings) {
	test(`closing a page puts focus back in the view: ${how}`, async ({ page }) => {
		await gallery(page, openIn)
		await card(page).click()
		await expect(page.locator(SURFACE[openIn])).toBeVisible()
		await close(page)
		await expect(page.locator(SURFACE[openIn])).toHaveCount(0)
		await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.dv-view'))).toBe(true)
	})
}
