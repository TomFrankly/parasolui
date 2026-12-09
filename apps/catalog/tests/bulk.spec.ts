import { expect, test, type Page } from '@playwright/test'
import { fixmeKnown } from './fixme'
import { STARTER } from './views-helpers'

// Several rows at once: the bulk bar over the toolbar, Edit property in every row menu, box selection in every layout.

async function openView(page: Page, name: string) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText(name, { exact: true }).first().click()
}

test('selected rows get the bulk bar, and a property button sets every one of them', async ({ page }) => {
	await openView(page, 'All features')
	const pick = page.getByTestId('row-pick')
	await pick.nth(0).click()
	await pick.nth(2).click({ modifiers: ['Shift'] })
	await expect(page.getByTestId('bulk-count')).toHaveText('3 selected')
	await page.getByTestId('bulk-field-status').click()
	await page.getByTestId('bulk-editor').getByRole('option', { name: 'Planned' }).click()
	await expect(page.locator('[data-parasol-toast-item] [data-toast-title]').first()).toHaveText('Set 3 values')
	for (const i of [0, 1, 2]) await expect(page.locator('[data-row-id]').nth(i)).toContainText('Planned')
	await expect(page.getByTestId('bulk-count')).toHaveText('3 selected')
	await page.getByTestId('bulk-clear').click()
	await expect(page.getByTestId('bulk-bar')).toHaveCount(0)
})

test('right-clicking a value in a selected row keeps the rows, and Edit property sets them all', async ({ page }) => {
	await openView(page, 'All features')
	const pick = page.getByTestId('row-pick')
	await pick.nth(0).click()
	await pick.nth(1).click({ modifiers: ['Shift'] })
	await page.locator('[data-row-id]').nth(1).locator('.parasol-tag', { hasText: 'Selection' }).click({ button: 'right' })
	await expect(page.getByTestId('menu-delete')).toContainText('Delete 2 rows')
	await page.getByTestId('menu-edit-property').click()
	await page.getByTestId('menu-edit-status').click()
	await page.getByTestId('bulk-editor').getByRole('option', { name: 'Idea' }).click()
	await expect(page.locator('[data-parasol-toast-item] [data-toast-title]').first()).toHaveText('Set 2 values')
	await expect(page.locator('[data-row-id]').nth(0)).toContainText('Idea')
	await expect(page.locator('[data-row-id]').nth(1)).toContainText('Idea')
})

test('the grip of one selected row opens the menu for all of them', async ({ page }) => {
	await openView(page, 'All features')
	const pick = page.getByTestId('row-pick')
	await pick.nth(0).click()
	await pick.nth(3).click({ modifiers: ['Shift'] })
	await page.locator('[data-row-id]').nth(2).hover()
	await page.getByTestId('grip').nth(2).click()
	await expect(page.getByTestId('menu-delete')).toContainText('Delete 4 rows')
	await expect(page.getByTestId('menu-edit-property')).toBeVisible()
	await expect(page.getByTestId('menu-move')).toHaveCount(0)
})

test('a click on a card opens it without selecting it; a ticked row in the table is selected, not opened', async ({ page }) => {
	await openView(page, 'Pictures')
	await page.getByTestId('card').first().click()
	await expect(page.getByTestId('item-page')).toBeVisible()
	// Nothing selected: the status line (only there for a selection or a note) doesn't show.
	await expect(page.getByTestId('status-selection')).toHaveCount(0)
	await expect(page.getByTestId('bulk-bar')).toHaveCount(0)

	await openView(page, 'All features')
	await page.getByTestId('row-pick').nth(1).click()
	await expect(page.getByTestId('bulk-count')).toHaveText('1 selected')
	await expect(page.getByTestId('item-page')).toHaveCount(0)
})

for (const [view, item] of [
	['Gallery', 'card'],
	['List', 'list-item'],
	['All features', null],
] as const) {
	test(`a box dragged from empty space selects what it touches (${view})`, async ({ page }) => {
		await openView(page, STARTER[view] ?? view)
		const items = page.locator('[data-row-id]')
		await expect(items.first()).toBeVisible()
		const a = (await items.nth(0).boundingBox())!
		const b = (await items.nth(1).boundingBox())!
		// From the empty space at the left of the view (the gallery's and list's padding; below the table's rows for the table).
		const host = (await page.getByTestId(item ? (view === 'Gallery' ? 'gallery' : 'list') : 'table').boundingBox())!
		if (item) {
			await page.mouse.move(host.x + 4, a.y - 4)
			await page.mouse.down()
			await page.mouse.move(b.x + 20, b.y + 10, { steps: 6 })
		} else {
			// A full table has no empty space; a search leaves a few rows and room below them, where the box starts and sweeps up.
			await page.getByTestId('search-button').click()
	await page.getByPlaceholder('Find rows').fill('select')
			await expect(items).toHaveCount(7)
			const last = (await items.nth(6).boundingBox())!
			const top = (await items.nth(1).boundingBox())!
			await page.mouse.move(last.x + 300, last.y + last.height + 60)
			await page.mouse.down()
			await page.mouse.move(last.x + 260, top.y + 4, { steps: 6 })
		}
		await expect(page.getByTestId('marquee')).toBeVisible()
		await page.mouse.up()
		await expect(page.getByTestId('marquee')).toHaveCount(0)
		// The bar is the table's; the other layouts act on what's selected from its right-click menu.
		if (item) {
			await expect(page.locator('[aria-selected="true"][data-row-id]')).toHaveCount(2)
			await expect(page.getByTestId('bulk-bar')).toHaveCount(0)
		} else await expect(page.getByTestId('bulk-count')).toHaveText('6 selected')
	})
}

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
