import { devices, expect, test, type Page } from '@playwright/test'
import { finger, middleOf } from './views-helpers'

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

/** The ids of the catalog's views of these layouts (the sample data's), first of each first. */
async function viewIds(page: Page, kinds: string[]) {
	return page.evaluate((kinds) => {
		const out: string[] = []
		const walk = (o: unknown): void => {
			if (Array.isArray(o)) o.forEach(walk)
			else if (o && typeof o === 'object') {
				const v = o as { id?: string; kind?: string; fields?: unknown }
				if (v.fields && kinds.includes(v.kind ?? '') && !out.some((id) => id === v.id)) out.push(v.id!)
				Object.values(o).forEach(walk)
			}
		}
		walk(JSON.parse(localStorage.getItem('parasol-catalog:views') ?? 'null'))
		return out
	}, kinds)
}

test('a tap on a list, gallery or board item opens its row', async ({ page }) => {
	await views(page)
	const ids = await viewIds(page, ['list', 'gallery', 'board'])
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

// A long press opens the menu a right-click opens, and nothing else: no page, no edit, no text selected.
test('a long press on a table value, or a list, gallery or board item, opens its menu and nothing else', async ({ page }) => {
	await views(page)
	const ids = await viewIds(page, ['table', 'list', 'gallery', 'board'])
	expect(ids.length).toBeGreaterThanOrEqual(4)
	for (const id of ids) {
		await page.goto(`/#/views/${id}`)
		const item = page.locator('[data-row-id]').first()
		await expect(item).toBeVisible()
		// A table's title, on its text (its icon and Open are buttons of their own); an item's middle.
		const target = (await item.locator('[data-cell]').count()) ? item.locator('[data-cell] .dv-text').first() : item
		const at = await middleOf(target)
		const f = await finger(page)
		await f.down(at.x, at.y)
		await f.rest()
		await expect(page.getByRole('menu'), id).toBeVisible()
		await f.up()
		await expect(page.getByRole('menu'), id).toBeVisible()
		await expect(page.getByTestId('page-close'), id).toHaveCount(0)
		await expect(page.locator('[data-row-id] :is(input, textarea, [contenteditable="true"])'), id).toHaveCount(0)
		expect(await page.evaluate(() => String(getSelection() ?? '')), id).toBe('')
		await page.keyboard.press('Escape')
		await expect(page.getByRole('menu'), id).toHaveCount(0)
	}
})

/** The board's columns, and the cards in one. */
const columns = (page: Page) => page.locator('[data-testid="board"] > [data-column-key]')
const cardsIn = (page: Page, key: string) => page.locator(`[data-column-key="${key}"] [data-row-id]`)

test('a board card held, then dragged to the next column, moves there, with Undo', async ({ page }) => {
	await views(page)
	const [board] = await viewIds(page, ['board'])
	await page.goto(`/#/views/${board}`)
	await expect(page.locator('[data-row-id]').first()).toBeVisible()
	const [a, b] = await columns(page).evaluateAll((els) => els.slice(0, 2).map((el) => (el as HTMLElement).dataset.columnKey!))
	const card = cardsIn(page, a).first()
	const id = (await card.getAttribute('data-row-id'))!
	const before = { a: await cardsIn(page, a).count(), b: await cardsIn(page, b).count() }
	const target = (await columns(page).nth(1).boundingBox())!
	const f = await finger(page)
	const from = await middleOf(card)
	await f.down(from.x, from.y)
	await f.rest()
	// Short of the screen's edge, where the board would scroll on its own.
	await f.move(Math.min(target.x + 30, page.viewportSize()!.width - 60), target.y + 120)
	await f.up()
	await expect(page.locator(`[data-column-key="${b}"] [data-row-id="${id}"]`)).toHaveCount(1)
	await expect(cardsIn(page, a)).toHaveCount(before.a - 1)
	await expect(page.getByTestId('page-close')).toHaveCount(0)
	await page.locator('[data-parasol-toast-item] [data-toast-action]', { hasText: 'Undo' }).tap()
	await expect(page.locator(`[data-column-key="${a}"] [data-row-id="${id}"]`)).toHaveCount(1)
	await expect(cardsIn(page, b)).toHaveCount(before.b)
})

test('a quick swipe across a board scrolls it and moves no card', async ({ page }) => {
	await views(page)
	const [board] = await viewIds(page, ['board'])
	await page.goto(`/#/views/${board}`)
	const card = page.locator('[data-row-id]').first()
	await expect(card).toBeVisible()
	const id = (await card.getAttribute('data-row-id'))!
	const home = await card.evaluate((el) => (el as HTMLElement).dataset.group)
	const scrolled = () => page.getByTestId('board').evaluate((el) => el.scrollLeft)
	const f = await finger(page)
	const from = await middleOf(card)
	await f.down(from.x, from.y)
	await f.move(from.x - 200, from.y, 6)
	await f.up()
	await expect.poll(scrolled).toBeGreaterThan(0)
	await expect(page.locator(`[data-row-id="${id}"]`)).toHaveAttribute('data-group', home!)
	await expect(page.getByRole('menu')).toHaveCount(0)
	await expect(page.getByTestId('page-close')).toHaveCount(0)
})

test('a board column held by its header, then dragged to the start, moves there', async ({ page }) => {
	await views(page)
	const [board] = await viewIds(page, ['board'])
	await page.goto(`/#/views/${board}`)
	await expect(page.locator('[data-row-id]').first()).toBeVisible()
	const keys = () => columns(page).evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.columnKey!))
	const [first, second] = await keys()
	// The second column in view, the first half off the screen.
	await page.getByTestId('board').evaluate((el) => (el.scrollLeft = 150))
	const head = columns(page).nth(1).getByTestId('board-column-head')
	const box = (await head.boundingBox())!
	const f = await finger(page)
	// The header's empty middle, between its name and its buttons.
	await f.down(box.x + box.width / 2, box.y + box.height / 2)
	await f.rest()
	// Its menu opened on the hold; the drag closes it.
	await expect(page.getByRole('menu')).toBeVisible()
	// To the board's start edge: it scrolls back on its own, and the column lands first.
	await f.move(20, box.y + box.height / 2)
	await expect(page.getByRole('menu')).toHaveCount(0)
	await expect.poll(() => page.getByTestId('board').evaluate((el) => el.scrollLeft)).toBe(0)
	await f.up()
	await expect.poll(async () => (await keys()).slice(0, 2)).toEqual([second, first])
})

test('a table row held, then dragged down, moves below the next row', async ({ page }) => {
	await views(page)
	const rows = page.locator('[data-testid="table"] [data-row-id]')
	await expect(rows.first()).toBeVisible()
	const order = () => rows.evaluateAll((els) => els.slice(0, 3).map((el) => (el as HTMLElement).dataset.rowId!))
	const [one, two, three] = await order()
	const cellOf = (i: number) => rows.nth(i).locator('[data-cell]').nth(1)
	const from = await middleOf(cellOf(0))
	const to = (await rows.nth(2).boundingBox())!
	const f = await finger(page)
	await f.down(from.x, from.y)
	await f.rest()
	// Into the top half of the third row: the held row lands before it.
	await f.move(from.x, to.y + 4)
	await f.up()
	await expect.poll(order).toEqual([two, one, three])
})

test('a list row held, then dragged down, moves below the next row', async ({ page }) => {
	await views(page)
	const [list] = await viewIds(page, ['list'])
	await page.goto(`/#/views/${list}`)
	const rows = page.locator('[data-testid="list-item"]')
	await expect(rows.first()).toBeVisible()
	const order = () => rows.evaluateAll((els) => els.slice(0, 3).map((el) => (el as HTMLElement).dataset.rowId!))
	const [one, two, three] = await order()
	const from = await middleOf(rows.nth(0))
	const to = (await rows.nth(2).boundingBox())!
	const f = await finger(page)
	await f.down(from.x, from.y)
	await f.rest()
	await f.move(from.x, to.y + 4)
	await f.up()
	await expect.poll(order).toEqual([two, one, three])
})
