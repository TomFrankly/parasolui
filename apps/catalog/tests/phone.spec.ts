import { devices, expect, test, type Page } from '@playwright/test'

// A phone under a finger (iPhone 13: 390px, a coarse pointer, touch). No other spec runs with a coarse
// pointer, so no shared sweep sees what the kit does there: rows open on a tap, menus have 44px rows,
// and a row's page is a full-height sheet with its labels over their values.
const { defaultBrowserType: _, ...iphone } = devices['iPhone 13']
test.use(iphone)

const TOUCH = 44

/** The catalog's views on fresh sample data, every view opening its rows as `openIn` says. */
async function views(page: Page, openIn?: 'center') {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await expect(page.locator('[data-row-id]').first()).toBeVisible()
	if (!openIn) return
	await page.evaluate((openIn) => {
		const key = 'parasol-catalog:views'
		const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
		const walk = (o: unknown): void => {
			if (Array.isArray(o)) o.forEach(walk)
			else if (o && typeof o === 'object') {
				if ('fields' in o && 'kind' in o) (o as { openIn?: string }).openIn = openIn
				Object.values(o).forEach(walk)
			}
		}
		walk(saved)
		localStorage.setItem(key, JSON.stringify(saved))
	}, openIn)
	await page.reload()
	await expect(page.locator('[data-row-id]').first()).toBeVisible()
}

const firstCell = (page: Page) => page.locator('[data-row-id]').first().locator('[data-cell]').first()

test('a tap on a table value opens its row, not an editor in the cell', async ({ page }) => {
	await views(page)
	await firstCell(page).tap()
	const back = page.getByTestId('page-close')
	await expect(back).toHaveAccessibleName('Back')
	await expect(page.locator('[data-row-id] [data-cell] :is(input, textarea)')).toHaveCount(0)
	const box = (await back.boundingBox())!
	expect(box.height).toBeGreaterThanOrEqual(TOUCH)
	expect(box.width).toBeGreaterThanOrEqual(TOUCH)
})

test('a row page on a phone puts each label over its value', async ({ page }) => {
	await views(page)
	await firstCell(page).tap()
	const props = page.getByTestId('page-properties')
	const label = (await props.locator('dt').first().boundingBox())!
	const value = (await props.locator('dd').first().boundingBox())!
	expect(value.y).toBeGreaterThanOrEqual(label.y + label.height - 1)
})

test('a center peek is a full-height sheet with a 44px Close', async ({ page }) => {
	await views(page, 'center')
	await firstCell(page).tap()
	const sheet = page.getByTestId('center-peek')
	await expect(sheet).toBeVisible()
	await expect(async () => {
		const box = (await sheet.boundingBox())!
		const vp = page.viewportSize()!
		expect(box.width).toBe(vp.width)
		expect(Math.round(box.height)).toBe(vp.height)
		expect(Math.round(box.y)).toBe(0)
	}).toPass()
	const close = sheet.getByTestId('page-close')
	await expect(close).toHaveAccessibleName('Close')
	expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(TOUCH)
	await close.tap()
	await expect(sheet).toBeHidden()
})

test('menu rows are 44px under a finger', async ({ page }) => {
	await views(page)
	await page.getByRole('button', { name: /more/ }).first().tap()
	const rows = page.getByRole('menuitem')
	await expect(rows.first()).toBeVisible()
	// Once it has grown in from 96% (menuMotionClass).
	await expect(async () => {
		for (const row of await rows.all()) expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(TOUCH)
	}).toPass()
})
