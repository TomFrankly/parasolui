// ViewHost's rowIn="modal": a row opened in a dialog over the view (ItemDialog). The
// catalog's Quick look gallery opens its cards that way.
import { expect, test, type Page } from '@playwright/test'
import { fixmeKnown } from './fixme'

async function openQuickLook(page: Page) {
	await page.setViewportSize({ width: 1400, height: 900 })
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText('Quick look', { exact: true }).first().click()
}

test('a card opens in a modal: picture beside the properties, ← → step, Space and Esc close', async ({ page }) => {
	await openQuickLook(page)
	const first = await page.getByTestId('card').nth(1).innerText()
	await page.getByTestId('card').nth(1).click()
	const dialog = page.getByTestId('item-dialog')
	await expect(dialog).toBeVisible()
	await expect(page.getByTestId('item-page')).toHaveCount(0)
	const title = page.getByTestId('item-dialog-title')
	await expect(title).toHaveText(first.split('\n')[0])
	await expect(page.getByTestId('item-dialog-pos')).toHaveText(/^2 of \d+$/)

	// Two columns: the picture's left of the properties.
	const pic = (await page.getByTestId('item-dialog-picture').boundingBox())!
	const props = (await title.boundingBox())!
	expect(pic.x + pic.width).toBeLessThanOrEqual(props.x)

	// The open row is in the address, as with the side pane.
	await expect(page).toHaveURL(/#\/views\/[^/]+\/[^/]+$/)

	await page.keyboard.press('ArrowRight')
	await expect(page.getByTestId('item-dialog-pos')).toHaveText(/^3 of \d+$/)
	await page.keyboard.press('ArrowLeft')
	await expect(page.getByTestId('item-dialog-pos')).toHaveText(/^2 of \d+$/)
	await page.getByTestId('dialog-next').click()
	await expect(page.getByTestId('item-dialog-pos')).toHaveText(/^3 of \d+$/)

	await page.getByTestId('item-dialog-title').click()
	await page.keyboard.press(' ')
	await expect(dialog).toHaveCount(0)
	await expect(page).toHaveURL(/#\/views\/[^/]+$/)

	await page.getByTestId('card').first().click()
	await expect(dialog).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(dialog).toHaveCount(0)
})

test('a click on the scrim closes it; a click inside, or an edit’s Esc, does not', async ({ page }) => {
	await openQuickLook(page)
	await page.getByTestId('card').first().click()
	const dialog = page.getByTestId('item-dialog')
	await expect(dialog).toBeVisible()

	// Editing a value in place: Esc drops the edit, not the dialog.
	await page.getByTestId('dialog-prop-effort').click()
	await expect(dialog.getByRole('textbox', { name: 'Effort' })).toBeFocused()
	await page.keyboard.press('Escape')
	await expect(dialog.getByRole('textbox', { name: 'Effort' })).toHaveCount(0)
	await expect(dialog).toBeVisible()

	await page.getByTestId('item-dialog-title').click()
	await expect(dialog).toBeVisible()
	await page.mouse.click(10, 450)
	await expect(dialog).toHaveCount(0)
})

test('Open as a page shows the row in place of the view', async ({ page }) => {
	await openQuickLook(page)
	await page.getByTestId('card').first().click()
	await page.getByTestId('dialog-open-page').click()
	await expect(page.getByTestId('item-dialog')).toHaveCount(0)
	await expect(page.getByTestId('item-page')).toBeVisible()
})

test('Space on the selected card opens it in the modal, as Quick Look does', async ({ page }) => {
	await openQuickLook(page)
	await page.getByTestId('card').first().click()
	const dialog = page.getByTestId('item-dialog')
	await expect(dialog).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(dialog).toHaveCount(0)
	// The gallery has the keys again: step to the next card and Space opens it.
	await page.getByTestId('gallery').focus()
	await page.keyboard.press('ArrowRight')
	const second = (await page.getByTestId('card').nth(1).innerText()).split('\n')[0]
	await page.keyboard.press(' ')
	await expect(dialog).toBeVisible()
	await expect(page.getByTestId('item-dialog-title')).toHaveText(second)
	await page.getByTestId('item-dialog-title').click()
	await page.keyboard.press(' ')
	await expect(dialog).toHaveCount(0)
})

test('a row’s untyped data shows as what it is: tags, a link, Yes/No, long text cut', async ({ page }) => {
	await openQuickLook(page)
	await page.getByTestId('card').first().click()
	const dialog = page.getByTestId('item-dialog')
	await expect(dialog).toBeVisible()
	await expect(dialog.getByText('Data', { exact: true })).toBeVisible()
	await expect(page.getByTestId('dialog-data-owners').locator('.parasol-tag')).toHaveText(['Ui Kit', 'Tokens'])
	await expect(page.getByTestId('dialog-data-stage')).toHaveText('Shipped')
	await expect(page.getByTestId('dialog-data-tracker').locator('a')).toHaveAttribute('href', 'https://example.com/tracker/TRK-101')
	await expect(page.getByTestId('dialog-data-storyPoints')).toHaveText('2')
	await expect(page.getByTestId('dialog-data-blocked')).toHaveText('No')
	// Ids and what the view already shows as a property are left out.
	await expect(page.getByTestId('dialog-data-id')).toHaveCount(0)
	await expect(page.getByTestId('dialog-data-feature')).toHaveCount(0)
	const more = page.getByTestId('dialog-data-summary').getByTestId('detail-more')
	await expect(more).toHaveText('Show all')
	await more.click()
	await expect(more).toHaveText('Show less')
})

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
