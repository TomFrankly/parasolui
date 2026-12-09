import { expect, test, type Page } from '@playwright/test'
import { fixmeKnown } from './fixme'
import { STARTER } from './views-helpers'

/**
 * Design rule 96: a double-click on a picture that is the thing itself opens the lightbox
 * (a table cell, a page's header and property list, a picture slot, a DetailPanel hero, an editor
 * picture); a double-click on a gallery or board card opens its page, picture included.
 */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const box = (page: Page) => page.locator('.media-lightbox')

/** The lightbox opened; Esc closes it. */
async function opensLarge(page: Page) {
	await expect(box(page)).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(box(page)).toBeHidden()
}

async function openView(page: Page, name?: string) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	if (name) await page.locator('.parasol-desktop').getByText(name, { exact: true }).first().click()
}
async function openPage(page: Page, row: string) {
	const title = page.locator(`[data-cell][data-row="${row}"][data-field="feature"]`)
	await title.hover()
	await title.getByTestId('open-row').click()
	await expect(page.getByTestId('item-page')).toBeVisible()
}

test('a table cell’s picture opens large on a double-click', async ({ page }) => {
	await openView(page)
	await page.locator('[data-cell][data-row="f1"][data-field="picture"]').dblclick()
	await opensLarge(page)
})

test('a page’s header picture and its picture property open large on a double-click, not a click', async ({ page }) => {
	await openView(page)
	await openPage(page, 'f1')
	const pane = page.getByTestId('item-page')
	// The row's own page cover, added from the page.
	await pane.hover()
	await pane.getByTestId('page-add-cover').click()
	await page.getByTestId('page-hero-picker-body-tab-upload').click()
	await page.getByTestId('page-hero-picker-body-file').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') })
	const hero = pane.getByTestId('page-hero')
	await expect(hero).toBeVisible()
	await hero.click()
	await page.waitForTimeout(300)
	await expect(box(page)).toHaveCount(0)
	await hero.dblclick()
	await opensLarge(page)
	// The calculated Picture, in the page's property list.
	const prop = pane.locator('dd[data-field="picture"] img')
	await prop.scrollIntoViewIfNeeded()
	await prop.dblclick()
	await opensLarge(page)
})

test('a picture slot opens large on a double-click or ↵, and a click only selects it', async ({ page }) => {
	await openView(page)
	await openPage(page, 'f2')
	const slot = page.getByTestId('page-image-screenshot')
	await slot.locator('input[type=file]').setInputFiles({ name: 'picked.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') })
	const img = slot.locator('img')
	await expect(img).toBeVisible()
	await img.click()
	await expect(slot).toBeFocused()
	await page.waitForTimeout(300)
	await expect(box(page)).toHaveCount(0)
	await img.dblclick()
	await opensLarge(page)
	await slot.focus()
	await page.keyboard.press('Enter')
	await opensLarge(page)
})

test('a DetailPanel hero (Media with lightbox) opens large on a double-click', async ({ page }) => {
	await page.goto('/#/solo/part:detailpanel')
	const hero = page.getByTestId('solo').locator('.parasol-media').first()
	await expect(hero.locator('img')).toBeVisible()
	await hero.dblclick()
	await opensLarge(page)
})

test('a picture block in the page editor opens large on a double-click', async ({ page }) => {
	await page.route('https://pictures.test/**', (route) => route.fulfill({ contentType: 'image/png', body: Buffer.from(PNG, 'base64') }))
	await page.goto('/#/solo/rule:81')
	const doc = page.locator('.pm-doc')
	await expect(doc).toBeVisible()
	await doc.locator('> *').first().click()
	await page.keyboard.press('End')
	await doc.evaluate((el) => {
		const data = new DataTransfer()
		data.setData('text/html', '<p>before</p><img src="https://pictures.test/mug.png" alt="A mug"><p>after</p>')
		data.setData('text/plain', 'before after')
		el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
	})
	const img = doc.locator('img.ref-image')
	await expect(img).toBeVisible()
	await img.dblclick()
	await opensLarge(page)
})

for (const view of ['Gallery', 'Board']) {
	test(`a ${view.toLowerCase()} card opens its page on a double-click, picture included; never the lightbox`, async ({ page }) => {
		await openView(page)
		// The board shows no cover by default: give it the Picture.
		await page.waitForFunction(() => localStorage.getItem('parasol-catalog:views'))
		await page.evaluate(() => {
			const views = JSON.parse(localStorage.getItem('parasol-catalog:views')!)
			for (const v of views) if (v.name === 'By status') v.gallery.cover = 'picture'
			localStorage.setItem('parasol-catalog:views', JSON.stringify(views))
		})
		await page.reload()
		await page.locator('.parasol-desktop').getByText(STARTER[view], { exact: true }).first().click()
		const pic = page.getByTestId('card').first().locator('img').first()
		await expect(pic).toBeVisible()
		await pic.dblclick()
		await expect(page.getByTestId('item-page')).toBeVisible()
		await page.waitForTimeout(300)
		await expect(box(page)).toHaveCount(0)
	})
}

test('rule 96’s example: the card opens its page, and the page’s picture opens large', async ({ page }) => {
	await page.goto('/#/solo/rule:96')
	const card = page.getByTestId('rule96-card')
	await card.locator('img').dblclick()
	await expect(page.getByTestId('rule96-page')).toBeVisible()
	await expect(box(page)).toHaveCount(0)
	await page.getByTestId('rule96-hero').dblclick()
	await opensLarge(page)
	// The Don't side: its picture takes the double-click, so the card's page never opens.
	await page.getByTestId('rule96-dont-card').locator('img').dblclick()
	await opensLarge(page)
	await expect(page.getByTestId('rule96-dont-page')).toHaveCount(0)
})

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
