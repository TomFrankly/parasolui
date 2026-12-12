// Cards' Layout settings: Card preview (a picture property, the row's page, or the first picture
// in it), Preview height, Masonry, cards with their title hidden too; and Open pages in (Side peek,
// Center peek, Full page), Notion's. The sample rows have pages (sampleBodies). Saving to the
// catalog's data is stopped, so a run leaves nothing behind.
import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'
import { STARTER, settingsPage } from './views-helpers'

async function gallery(page: Page) {
	await page.route('**/__catalog/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText(STARTER.Gallery, { exact: true }).first().click()
	await page.getByTestId('settings-toggle').click()
	await page.getByTestId('settings-layout').click()
}

async function pick(page: Page, menu: string, item: string) {
	await page.getByTestId(menu).click()
	await page.getByTestId(item).click()
}

const card = (page: Page, row: string) => page.locator(`[data-testid="card"][data-row-id="${row}"]`)

test('Page content previews each page, cut at Preview height; Masonry lets cards keep their own heights', async ({ page }) => {
	await gallery(page)
	await pick(page, 'cards-cover', 'cards-cover-content')
	await expect(card(page, 'f3').getByTestId('page-preview')).toContainText('Grab the corner')
	// The page's numbered list keeps its numbers.
	await expect(card(page, 'f3').locator('[data-kind="ordered"]').first()).toHaveAttribute('data-ordinal', '1')
	// Cards line up: every cover box is one height.
	const heights = () => page.getByTestId('card').evaluateAll((els) => els.slice(0, 6).map((e) => Math.round(e.getBoundingClientRect().height)))
	expect(new Set(await heights()).size).toBe(1)

	await pick(page, 'cards-length', 'cards-length-b3')
	await expect(card(page, 'f3').locator('.pm-doc > *')).toHaveCount(3)

	await page.getByTestId('cards-masonry').click()
	await expect(page.locator('.dv-masonry')).toBeVisible()
	expect(new Set(await heights()).size).toBeGreaterThan(1)
	// Whole page: a long page shows all of it.
	await pick(page, 'cards-length', 'cards-length-all')
	await expect(card(page, 'f9').getByTestId('page-preview')).toContainText('A tap selects')
	await page.getByTestId('settings-toggle').click()
	await page.getByTestId('gallery').screenshot({ path: 'test-results/card-preview-masonry.png' })
})

/** Each masonry column's cards, top to bottom. */
const columns = (page: Page) => page.locator('.dv-masonry .dv-col').evaluateAll((cols) => cols.map((c) => [...c.querySelectorAll<HTMLElement>('[data-testid="card"]')].map((e) => e.dataset.rowId!)))

async function dragTo(page: Page, from: string, to: string, half: 'top' | 'bottom') {
	const a = (await card(page, from).boundingBox())!
	const b = (await card(page, to).boundingBox())!
	await page.mouse.move(a.x + a.width / 2, a.y + 20)
	await page.mouse.down()
	await page.mouse.move(a.x + a.width / 2 + 10, a.y + 30, { steps: 3 })
	const y = half === 'top' ? b.y + 10 : b.y + b.height - 10
	await page.mouse.move(b.x + b.width / 2, y, { steps: 8 })
	await page.mouse.up()
}

test('A card dragged in a masonry gallery lands in the slot the drop line shows', async ({ page }) => {
	await gallery(page)
	await pick(page, 'cards-cover', 'cards-cover-image')
	await page.getByTestId('cards-masonry').click()
	await page.getByTestId('settings-toggle').click()
	const before = await columns(page)
	expect(before.length).toBeGreaterThan(2)
	// Forward: the first card onto the second card of the second column takes that card's slot.
	const held = before[0][0]
	await dragTo(page, held, before[1][1], 'top')
	await expect.poll(async () => (await columns(page))[1][1]).toBe(held)
	// Back: the card at the second column's second slot onto the first column's top.
	await dragTo(page, held, (await columns(page))[0][0], 'top')
	await expect.poll(async () => (await columns(page))[0][0]).toBe(held)
	expect(await columns(page)).toEqual(before)
	// Just under itself in its own column: nothing moves.
	await dragTo(page, held, before[0][1], 'top')
	expect(await columns(page)).toEqual(before)
})

test('First image in page shows the page’s picture at its own shape in a masonry gallery', async ({ page }) => {
	await gallery(page)
	await pick(page, 'cards-cover', 'cards-cover-image')
	await page.getByTestId('cards-masonry').click()
	const img = card(page, 'f2').locator('.parasol-record-card-cover img')
	await expect(img).toHaveAttribute('src', /^data:image\/svg/)
	// 320 × 420: taller than wide.
	const box = (await img.boundingBox())!
	expect(box.height).toBeGreaterThan(box.width)
	// A page with no picture has no cover box when cards keep their own heights.
	await expect(card(page, 'f4').locator('.parasol-record-card-cover')).toHaveCount(0)
})

test('Hide all on cards hides the title too: a card is its preview alone', async ({ page }) => {
	await gallery(page)
	await pick(page, 'cards-cover', 'cards-cover-image')
	await settingsPage(page, 'fields')
	await page.getByTestId('hide-all-fields').click()
	await expect(page.getByTestId('fields-list').locator('[data-field-row]')).toHaveCount(0)
	const f2 = card(page, 'f2')
	await expect(f2.locator('.parasol-record-card-title')).toHaveCount(0)
	await expect(f2.locator('.parasol-record-card-body')).toHaveCount(0)
	await expect(f2).toHaveAttribute('aria-label', 'Click a value to edit it')
	// A card with nothing to show keeps its title, so it is never blank.
	await expect(card(page, 'f4').locator('.parasol-record-card-title')).toHaveCount(1)
	await page.getByTestId('show-all-fields').click()
	await expect(f2.locator('.parasol-record-card-title')).toHaveCount(1)
})

test('Open pages in: Center peek opens a dialog over the view, Full page in its place', async ({ page }) => {
	await gallery(page)
	await pick(page, 'layout-open-in', 'layout-open-in-center')
	await page.getByTestId('settings-toggle').click()
	await card(page, 'f1').click()
	const peek = page.getByTestId('center-peek')
	await expect(peek.getByTestId('item-page')).toBeVisible()
	await expect(page.locator('[data-testid="item-page"]')).toHaveCount(1)
	// No close button (Esc or a click outside closes it); 100px from the window's top and bottom.
	await expect(peek.getByTestId('page-close')).toHaveCount(0)
	const vh = page.viewportSize()!.height
	const box = (await peek.boundingBox())!
	expect(Math.abs(box.y - 100)).toBeLessThan(40)
	expect(Math.abs(vh - (box.y + box.height) - 100)).toBeLessThan(40)
	await page.screenshot({ path: 'test-results/center-peek.png' })
	// A narrow window keeps the center peek, 50px from the sides.
	await page.setViewportSize({ width: 760, height: 800 })
	await expect(peek.getByTestId('item-page')).toBeVisible()
	const narrow = (await peek.boundingBox())!
	expect(narrow.x).toBeGreaterThanOrEqual(45)
	// A phone's window makes it a full-width sheet, with a Close.
	await page.setViewportSize({ width: 420, height: 800 })
	await expect(async () => {
		const sheet = (await peek.boundingBox())!
		expect(Math.round(sheet.x)).toBe(0)
		expect(Math.round(sheet.width)).toBe(420)
	}).toPass()
	await expect(peek.getByTestId('page-close')).toHaveAccessibleName('Close')
	await page.setViewportSize({ width: 1280, height: 800 })
	// Its expand button goes full page, and back to the center peek.
	await peek.getByTestId('page-mode').click()
	await expect(peek).toHaveCount(0)
	await expect(page.locator('.dv-full [data-testid="item-page"]')).toBeVisible()
	await page.getByTestId('page-mode').click()
	await expect(page.getByTestId('center-peek').getByTestId('item-page')).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('center-peek')).toHaveCount(0)

	await page.getByTestId('settings-toggle').click()
	await page.getByTestId('settings-layout').click()
	await pick(page, 'layout-open-in', 'layout-open-in-page')
	await page.getByTestId('settings-toggle').click()
	await card(page, 'f1').click()
	await expect(page.locator('.dv-full [data-testid="item-page"]')).toBeVisible()
})

markKnown()
