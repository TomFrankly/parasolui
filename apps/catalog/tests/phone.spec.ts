import { devices, expect, test, type Page } from '@playwright/test'

// A phone under a finger (iPhone 13: 390px, a coarse pointer, touch). No other spec runs with a coarse
// pointer, so no shared sweep sees what the kit does there: a table's Open shows with no hover, menus
// have 44px rows, and a row's page is a full-height sheet with its labels over their values.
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
const openRow = (page: Page) => page.getByTestId('open-row').first()

test("a table's Open shows without a hover, and a tap on it opens the row", async ({ page }) => {
	await views(page)
	await expect(openRow(page)).toHaveCSS('opacity', '1')
	await expect(openRow(page)).toHaveAccessibleName('Open')
	await openRow(page).tap()
	const back = page.getByTestId('page-close')
	await expect(back).toHaveAccessibleName('Back')
	// Once the page has slid in.
	await expect(async () => {
		const box = (await back.boundingBox())!
		expect(Math.round(box.height)).toBeGreaterThanOrEqual(TOUCH)
		expect(Math.round(box.width)).toBeGreaterThanOrEqual(TOUCH)
	}).toPass()
})

test('a tap on a table value away from Open edits it in place', async ({ page }) => {
	await views(page)
	const cell = firstCell(page)
	const box = (await cell.boundingBox())!
	await page.touchscreen.tap(box.x + 12, box.y + box.height / 2)
	await page.touchscreen.tap(box.x + 12, box.y + box.height / 2)
	await expect(cell.locator(':is(input, textarea, [contenteditable="true"])')).toHaveCount(1)
	await expect(page.getByTestId('page-close')).toHaveCount(0)
})

test('a row page on a phone puts each label over its value', async ({ page }) => {
	await views(page)
	await openRow(page).tap()
	const props = page.getByTestId('page-properties')
	const label = (await props.locator('dt').first().boundingBox())!
	const value = (await props.locator('dd').first().boundingBox())!
	expect(value.y).toBeGreaterThanOrEqual(label.y + label.height - 1)
})

test('a center peek is a full-height sheet with a 44px Close', async ({ page }) => {
	await views(page, 'center')
	await openRow(page).tap()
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
		for (const row of await rows.all()) expect(Math.round((await row.boundingBox())!.height)).toBeGreaterThanOrEqual(TOUCH)
	}).toPass()
})

test('a tap on a list, gallery or board item opens its row', async ({ page }) => {
	await views(page)
	const ids = await page.evaluate(() => {
		const out: string[] = []
		const walk = (o: unknown): void => {
			if (Array.isArray(o)) o.forEach(walk)
			else if (o && typeof o === 'object') {
				const v = o as { id?: string; kind?: string; fields?: unknown }
				if (v.fields && ['list', 'gallery', 'board'].includes(v.kind ?? '') && !out.some((id) => id === v.id)) out.push(v.id!)
				Object.values(o).forEach(walk)
			}
		}
		walk(JSON.parse(localStorage.getItem('parasol-catalog:views') ?? 'null'))
		return out
	})
	expect(ids.length).toBeGreaterThanOrEqual(3)
	for (const id of ids) {
		await page.goto(`/#/views/${id}`)
		const item = page.locator('[data-row-id]').first()
		await expect(item).toBeVisible()
		const box = (await item.boundingBox())!
		await page.touchscreen.tap(box.x + box.width / 2, box.y + Math.min(box.height / 2, 20))
		await expect(page.getByTestId('page-close'), id).toHaveAccessibleName('Back')
	}
})
