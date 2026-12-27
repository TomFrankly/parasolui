import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'
import { STARTER } from './views-helpers'

async function open(page: Page, name?: string) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	if (name) await page.locator('.parasol-desktop').getByText(name, { exact: true }).first().click()
}

test('a choice field’s options are renamed, recolored, reordered and removed in Edit property', async ({ page }) => {
	await open(page, STARTER.Board)
	await expect(page.getByTestId('board-column')).toHaveCount(4)
	await page.locator('.parasol-desktop').getByText('All features', { exact: true }).first().click()
	await page.getByTestId('header-menu-status').click()
	await page.getByTestId('edit-property-status').click()
	const editor = page.getByTestId('property-editor')
	const rows = editor.getByTestId('option-row')
	await expect(rows).toHaveCount(4)
	const menu = (i: number) => rows.nth(i).locator('[data-testid^="option-menu-"]')
	// Rename in place: a double-click turns the pill into a field.
	await rows.nth(0).locator('[data-testid^="option-pill-"]').dblclick()
	await editor.getByTestId('option-rename').fill('Someday')
	await page.keyboard.press('Enter')
	await menu(0).click()
	await page.getByTestId('option-color').click()
	await page.getByRole('menuitemradio', { name: 'Violet' }).click()
	// Drag the first option below the second by its grip.
	const grip = rows.nth(0).locator('[data-testid^="option-grip-"]')
	const to = await rows.nth(1).boundingBox()
	await grip.hover()
	await page.mouse.down()
	await page.mouse.move(to!.x + 20, to!.y + to!.height - 2, { steps: 8 })
	await page.mouse.up()
	await expect(rows.nth(1)).toContainText('Someday')
	await menu(2).click()
	await page.getByTestId('option-delete').click()
	await expect(rows).toHaveCount(3)
	await page.keyboard.press('Escape')
	await page.locator('.parasol-desktop').getByText('By status', { exact: true }).first().click()
	const columns = page.getByTestId('board-column')
	await expect(columns).toHaveCount(3)
	await expect(columns.nth(1)).toContainText('Someday')
	// Undo is a key and a ⋯ menu item, not a header button (rule 85).
	await page.getByTestId('board').click({ position: { x: 4, y: 4 } })
	await page.keyboard.press('ControlOrMeta+z')
	await expect(page.getByTestId('board-column')).toHaveCount(4)
})

test('a view exports as CSV, and a CSV file comes in as new rows', async ({ page }) => {
	await open(page)
	await page.getByTestId('view-more').click()
	const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-csv').click()])
	expect(file.suggestedFilename()).toBe('All features.csv')
	const rows = page.locator('[data-cell][data-field="feature"]')
	const n = await rows.count()
	await page.getByTestId('csv-file').setInputFiles({ name: 'more.csv', mimeType: 'text/csv', buffer: Buffer.from('Feature,Status,Owner\n"Comes from, a file",Idea,Tom\n') })
	await expect(page.locator('[data-parasol-toast-item] [data-toast-title]').first()).toContainText('Imported a row (added Owner)')
	await expect(rows).toHaveCount(n + 1)
	await expect(rows.last()).toContainText('Comes from, a file')
	await page.getByTestId('table').focus()
	await page.keyboard.press('Meta+z')
	await expect(rows).toHaveCount(n)
})

test('a view is renamed in place in the sidebar', async ({ page }) => {
	await open(page, 'By area')
	await page.getByTestId('views-menu').click()
	await page.getByTestId('view-rename').click()
	const name = page.getByTestId('view-name')
	await expect(name).toBeFocused()
	await name.fill('Areas')
	await name.press('Enter')
	await expect(page.locator('.parasol-sidebar-item', { hasText: 'Areas' })).toBeVisible()
	await expect(page.getByTestId('view-name')).toHaveCount(0)
})

test('a number field’s unit is picked from its column menu: presets, None, Custom…, and undo', async ({ page }) => {
	await open(page, 'Table')
	const cell = page.locator('[data-cell][data-row="f1"][data-field="effort"]')
	await expect(cell.getByTestId('unit')).toHaveText(/h$/)
	const pick = async (id: string) => {
		await page.getByTestId('header-menu-effort').click()
		await page.getByTestId('unit-menu-effort').click()
		await page.getByTestId(id).click()
	}
	// A currency goes before the number, with no space.
	await pick('unit-€')
	await expect(cell.getByTestId('unit')).toHaveText('€')
	expect(await cell.evaluate((el) => el.querySelector('.dv-text')!.firstElementChild?.getAttribute('data-testid'))).toBe('unit')
	// Percent after it.
	await pick('unit-%')
	await expect(cell.locator('.dv-text')).toHaveText(/\d%$/)
	// None takes it away.
	await pick('unit-none')
	await expect(cell.getByTestId('unit')).toHaveCount(0)
	// Custom… types one in place.
	await pick('unit-custom')
	await page.getByTestId('unit-input-effort').fill('pts')
	await page.keyboard.press('Enter')
	await expect(cell.getByTestId('unit')).toHaveText(/pts$/)
	// Each is one undo step.
	await page.getByTestId('table').focus()
	await page.keyboard.press('ControlOrMeta+z')
	await expect(cell.getByTestId('unit')).toHaveCount(0)
	await page.keyboard.press('ControlOrMeta+z')
	await expect(cell.locator('.dv-text')).toHaveText(/\d%$/)
})

test('All features shows the Screenshot column, and saved views get it once', async ({ page }) => {
	await open(page, 'All features')
	await expect(page.getByTestId('header-screenshot')).toBeVisible()
	const hide = () =>
		page.evaluate(() => {
			const views = JSON.parse(localStorage.getItem('parasol-catalog:views')!)
			for (const v of views) if (v.name === 'All features') v.fields.find((p: { id: string }) => p.id === 'screenshot').hidden = true
			localStorage.setItem('parasol-catalog:views', JSON.stringify(views))
		})
	await expect.poll(() => page.evaluate(() => !!localStorage.getItem('parasol-catalog:views'))).toBe(true)
	// Views saved before the column was shown get it on the next load.
	await hide()
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views:screenshot-shown'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText('All features', { exact: true }).first().click()
	await expect(page.getByTestId('header-screenshot')).toBeVisible()
	// Only once: hidden again, it stays hidden.
	await hide()
	await page.reload()
	await page.locator('.parasol-desktop').getByText('All features', { exact: true }).first().click()
	await expect(page.getByTestId('header-screenshot')).toHaveCount(0)
})

markKnown()
