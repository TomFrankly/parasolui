// A row page's cover is the row's own (the source's pageCover field), not the cards' picture: Add
// cover over the title, Change, Reposition and Remove, whatever Cards → Cover shows. As a property
// it's a column hidden until shown, and not listed again on the page. Shown on cards (Cards → Cover
// → Page cover) it's cropped on the same focal point. The picker's Upload tab takes a file, so
// Commons isn't called. With an icon over the cover, the cover's bottom edge beside the icon still
// drags.
import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'
import { settled, STARTER } from './views-helpers'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

async function fresh(page: Page) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
}

test('the page cover is a property hidden until shown, and not listed on the page', async ({ page }) => {
	await fresh(page)
	await expect(page.locator('[data-field="pageCover"]')).toHaveCount(0)
	const title = page.locator('[data-cell][data-row="f1"][data-field="feature"]')
	await title.hover()
	await title.getByTestId('open-row').click()
	const pane = page.getByTestId('item-page')
	await expect(pane.getByTestId('page-prop-pageCover')).toHaveCount(0)
	// No cover yet, whatever the cards show (the calculated Picture).
	await expect(pane.getByTestId('page-hero')).toHaveCount(0)
})

test('Add cover, Reposition (a card showing it crops it the same) and Remove', async ({ page }) => {
	await fresh(page)
	await page.locator('.parasol-desktop').getByText(STARTER.Gallery, { exact: true }).first().click()
	const card = page.getByTestId('card').first()
	await card.click()
	const pane = page.getByTestId('item-page')
	await expect(pane.getByTestId('page-hero')).toHaveCount(0)

	await pane.hover()
	const add = pane.getByTestId('page-add-cover')
	await expect(add).toBeVisible()
	await add.click()
	await page.getByTestId('page-hero-picker-body-tab-upload').click()
	await page.getByTestId('page-hero-picker-body-file').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: PNG })
	const hero = pane.getByTestId('page-hero')
	await expect(hero).toBeVisible()
	await expect(add).toHaveCount(0)

	await hero.hover()
	await pane.getByTestId('page-hero-bar-reposition').click()
	const editor = pane.getByTestId('page-hero-editor')
	await expect(editor).toBeFocused()
	const b = (await editor.boundingBox())!
	await page.mouse.click(b.x + b.width * 0.1, b.y + b.height * 0.5)
	// Dragging the picture moves it; the page's box select doesn't start under it.
	await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.5)
	await page.mouse.down()
	await page.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.3, { steps: 6 })
	await expect(page.getByTestId('editor-select-box')).toHaveCount(0)
	await page.mouse.up()
	await expect(editor.locator('.parasol-cover-hint')).toHaveText('Drag to move · Click to set anchor')
	await page.mouse.wheel(0, -200)
	await editor.focus()
	await page.keyboard.press('Enter')
	await expect(editor).toHaveCount(0)
	await expect(pane.getByTestId('page-hero-img')).toHaveAttribute('style', /transform: scale/)

	// Cards → Cover → Page cover: the card crops it on the same focal point.
	await page.getByTestId('panel-cards').click()
	await page.getByTestId('cards-cover').click()
	await page.getByTestId('cards-cover-pageCover').click()
	await page.keyboard.press('Escape')
	await expect(card.locator('img').first()).toHaveAttribute('style', /transform: scale/)

	await hero.hover()
	await pane.getByTestId('page-hero-bar-more').click()
	await page.getByTestId('page-hero-bar-remove').click()
	await expect(hero).toHaveCount(0)
	await pane.hover()
	await expect(add).toBeVisible()
})

// Which elements the pointer is over decides what shows, and the zone's edges come from layout and
// scrolling, so only a browser can check it.
test('Add cover shows only from the bar to the end of the title, across the pane', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 420 })
	await fresh(page)
	await page.locator('.parasol-desktop').getByText(STARTER.Gallery, { exact: true }).first().click()
	await page.getByTestId('card').first().click()
	const pane = page.getByTestId('item-page')
	const add = pane.getByTestId('page-add-cover')
	const row = pane.locator('.dv-page-add')
	const title = pane.getByTestId('page-title')
	const scroller = pane.locator('.dv-scroll')
	// The pane has slid in before its edges are measured.
	await expect(pane).toBeVisible()
	await settled(page)
	const box = (await pane.boundingBox())!
	const bar = (await pane.locator('.dv-bars').boundingBox())!
	const titleEnd = async () => {
		const t = (await title.boundingBox())!
		return t.y + t.height
	}
	const shows = (on: boolean) => expect(row).toHaveCSS('opacity', on ? '1' : '0')
	// Past the split handle, which lies over the pane's first pixels.
	const left = box.x + 12
	const middle = box.x + box.width / 2

	await page.mouse.move(middle, bar.y + bar.height / 2)
	await shows(false)
	for (const x of [middle, left, box.x + box.width - 20]) {
		await page.mouse.move(x, bar.y + bar.height + 3)
		await shows(true)
		await page.mouse.move(x, (await titleEnd()) - 2)
		await shows(true)
		await page.mouse.move(x, (await titleEnd()) + 4)
		await shows(false)
	}

	// A longer title takes the zone down with it, under a still pointer.
	const under = (await titleEnd()) + 4
	const name = await title.inputValue()
	await title.fill(`${name} and a good many more words `.repeat(6))
	expect(await titleEnd()).toBeGreaterThan(under)
	await shows(true)
	await title.fill(name)
	// Typing past the pane's end scrolled the page.
	await scroller.evaluate((el) => (el.scrollTop = 0))
	await expect.poll(titleEnd).toBeCloseTo(under - 4, 0)
	await shows(false)

	// So does scrolling: the title goes up past the pointer, then comes back to it.
	await page.mouse.move(middle, (await titleEnd()) - 2)
	await shows(true)
	await scroller.evaluate((el) => (el.scrollTop = 60))
	await shows(false)
	await scroller.evaluate((el) => (el.scrollTop = 0))
	await shows(true)

	// Out of the pane they go; by keyboard they show; and they stay while the picker is open.
	await page.mouse.move(box.x - 20, bar.y + bar.height + 10)
	await shows(false)
	await add.focus()
	await shows(true)
	await add.click()
	await expect(page.getByTestId('page-hero-picker-body-tab-upload')).toBeVisible()
	await page.mouse.move(middle, box.y + box.height - 10)
	await shows(true)
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('page-hero-picker-body-tab-upload')).toHaveCount(0)
	await add.blur()
	await shows(false)
})

test('a page cover and its framing are still there after a reload', async ({ page }) => {
	await fresh(page)
	await page.locator('.parasol-desktop').getByText(STARTER.Gallery, { exact: true }).first().click()
	await page.getByTestId('card').first().click()
	const pane = page.getByTestId('item-page')
	await pane.hover()
	await pane.getByTestId('page-add-cover').click()
	await page.getByTestId('page-hero-picker-body-tab-upload').click()
	await page.getByTestId('page-hero-picker-body-file').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: PNG })
	const hero = pane.getByTestId('page-hero')
	await hero.hover()
	await pane.getByTestId('page-hero-bar-reposition').click()
	const editor = pane.getByTestId('page-hero-editor')
	const b = (await editor.boundingBox())!
	await page.mouse.click(b.x + b.width * 0.1, b.y + b.height * 0.5)
	await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.5)
	await page.mouse.wheel(0, -200)
	await editor.focus()
	await page.keyboard.press('Enter')
	const style = await pane.getByTestId('page-hero-img').getAttribute('style')
	// Saved a moment after the change.
	await page.waitForTimeout(600)

	await page.reload()
	await page.locator('.parasol-desktop').getByText(STARTER.Gallery, { exact: true }).first().click()
	await page.getByTestId('card').first().click()
	await expect(page.getByTestId('item-page').getByTestId('page-hero-img')).toHaveAttribute('style', style!)
})

test('with an icon over the cover, the rest of the cover’s bottom edge still drags', async ({ page }) => {
	await fresh(page)
	await page.locator('.parasol-desktop').getByText(STARTER.Gallery, { exact: true }).first().click()
	// A card whose row has an icon, so its page draws the icon's row over the cover's edge.
	await page.getByTestId('card').filter({ has: page.locator('.parasol-icon-value') }).first().click()
	const pane = page.getByTestId('item-page')
	await pane.hover()
	await pane.getByTestId('page-add-cover').click()
	await page.getByTestId('page-hero-picker-body-tab-upload').click()
	await page.getByTestId('page-hero-picker-body-file').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: PNG })
	const hero = pane.getByTestId('page-hero')
	await expect(hero).toBeVisible()
	await expect(page.getByTestId('page-hero-picker-body-tab-upload')).toHaveCount(0)
	const icon = (await pane.getByTestId('page-icon').boundingBox())!
	const edge = (await pane.getByTestId('page-hero-resize').boundingBox())!
	const y = edge.y + edge.height / 2
	// Every point along the edge that isn't the icon itself reaches the edge, not the icon's row.
	const xs = Array.from({ length: 19 }, (_, i) => edge.x + (edge.width * (i + 1)) / 20).filter((x) => x < icon.x - 2 || x > icon.x + icon.width + 2)
	const reached = () => page.evaluate(({ xs, y }) => xs.filter((x) => !document.elementFromPoint(x, y)?.closest('[data-testid="page-hero-resize"]')), { xs, y })
	// The picker fades out over the page first.
	await expect.poll(reached).toEqual([])
	// And a drag there resizes the cover.
	const before = (await hero.boundingBox())!.height
	const x = icon.x + icon.width + 40
	await hero.hover()
	await page.mouse.move(x, y)
	await page.mouse.down()
	await page.mouse.move(x, y - 60, { steps: 6 })
	await page.mouse.up()
	await expect.poll(async () => (await hero.boundingBox())!.height).toBeLessThan(before - 30)
})

test('the cover’s height is still there after a reload: from its menu, dragged, and with Lock aspect ratio', async ({ page }) => {
	const dropped: string[] = []
	page.on('console', (m) => void (m.text().includes('[@parasolui/views]') && dropped.push(m.text())))
	const pane = page.getByTestId('item-page')
	const hero = pane.getByTestId('page-hero')
	const open = async () => {
		await page.locator('.parasol-desktop').getByText(STARTER.Gallery, { exact: true }).first().click()
		await page.getByTestId('card').first().click()
	}
	const height = async () => Math.round((await hero.boundingBox())!.height)
	const menu = async () => {
		await hero.hover()
		await pane.getByTestId('page-hero-bar-more').click()
	}
	/** Reloads once it's saved (a moment after the change), and opens the page again. */
	const reopened = async () => {
		await page.waitForTimeout(600)
		await page.reload()
		await open()
		await expect(hero).toBeVisible()
	}
	await fresh(page)
	await open()
	await pane.hover()
	await pane.getByTestId('page-add-cover').click()
	await page.getByTestId('page-hero-picker-body-tab-upload').click()
	await page.getByTestId('page-hero-picker-body-file').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: PNG })
	await expect(hero).toBeVisible()
	const first = await height()

	await menu()
	await page.getByTestId('page-hero-height-small').click()
	await expect(hero).toHaveAttribute('data-height', 'small')
	await expect.poll(height).toBeLessThan(first)
	const small = await height()
	await reopened()
	await expect(hero).toHaveAttribute('data-height', 'small')
	await expect.poll(height).toBe(small)

	await hero.hover()
	const edge = (await pane.getByTestId('page-hero-resize').boundingBox())!
	const [x, y] = [edge.x + edge.width * 0.75, edge.y + edge.height / 2]
	await page.mouse.move(x, y)
	await page.mouse.down()
	await page.mouse.move(x, y + 90, { steps: 6 })
	await page.mouse.up()
	await expect.poll(height).toBeGreaterThan(small + 60)
	const dragged = await height()
	await reopened()
	await expect(hero).toHaveAttribute('data-height', 'custom')
	await expect.poll(height).toBe(dragged)

	await menu()
	const lock = page.getByTestId('page-hero-height-lock')
	await expect(lock).toHaveAttribute('aria-checked', 'false')
	await lock.click()
	await expect(lock).toHaveAttribute('aria-checked', 'true')
	await reopened()
	// The shape is kept to three decimals, so the height is right to a pixel.
	await expect.poll(async () => Math.abs((await height()) - dragged)).toBeLessThanOrEqual(1)
	await menu()
	await expect(lock).toHaveAttribute('aria-checked', 'true')
	// Every setting was kept, so nothing is said to be ignored (it's said after five seconds).
	await page.waitForTimeout(5500)
	expect(dropped).toEqual([])
})

test('a cover reaches both edges of its pane, on a page that fits and on one that scrolls up to the scrollbar', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 2600 })
	await fresh(page)
	await page.locator('.parasol-desktop').getByText(STARTER.Gallery, { exact: true }).first().click()
	await page.getByTestId('card').first().click()
	const pane = page.getByTestId('item-page')
	await pane.hover()
	await pane.getByTestId('page-add-cover').click()
	await page.getByTestId('page-hero-picker-body-tab-upload').click()
	await page.getByTestId('page-hero-picker-body-file').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: PNG })
	await expect(pane.getByTestId('page-hero')).toBeVisible()
	const edges = () =>
		pane.locator('.dv-scroll').evaluate((scroll) => {
			const [box, cover, title] = [scroll, scroll.querySelector('.dv-hero')!, scroll.querySelector('.dv-inner')!].map((el) => el.getBoundingClientRect())
			const bar = scroll.scrollHeight > scroll.clientHeight ? scroll.offsetWidth - scroll.clientWidth : 0
			return { scrolls: scroll.scrollHeight > scroll.clientHeight, start: Math.round(cover.left - box.left), end: Math.round(box.right - bar - cover.right), column: Math.round(title.left - box.left) }
		})
	await expect.poll(edges).toMatchObject({ scrolls: false, start: 0, end: 0 })
	const { column } = await edges()
	await page.setViewportSize({ width: 1280, height: 420 })
	// The text's column stays where it was.
	await expect.poll(edges).toEqual({ scrolls: true, start: 0, end: 0, column })
})

markKnown()
