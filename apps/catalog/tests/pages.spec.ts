import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'
import { pickLayout } from './views-helpers'

async function openView(page: Page, name: string) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText(name, { exact: true }).first().click()
}
const column = (page: Page, key: string) => page.locator(`[data-testid="board-column"][data-key="${key}"]`)

test('a card renames from its menu, with F2, and as a new row', async ({ page }) => {
	await openView(page, 'By status')
	const card = column(page, 'idea').getByTestId('card').first()
	await card.click({ button: 'right' })
	await page.getByTestId('menu-rename').click()
	await page.getByTestId('title-input').fill('Renamed from the menu')
	await page.keyboard.press('Enter')
	await expect(card).toContainText('Renamed from the menu')

	// A click opens the card (it isn't selected); F2 renames the open card.
	await card.click()
	await page.keyboard.press('F2')
	await page.getByTestId('title-input').fill('Renamed with F2')
	await page.keyboard.press('Enter')
	await expect(card).toContainText('Renamed with F2')
	await page.keyboard.press('Meta+z')
	await expect(card).toContainText('Renamed from the menu')

	await column(page, 'planned').getByTestId('board-new').click()
	await expect(page.getByTestId('title-input')).toBeFocused()
	await page.keyboard.type('A brand new card')
	await page.keyboard.press('Enter')
	await expect(column(page, 'planned').getByTestId('card')).toContainText('A brand new card')
})

test('the menu duplicates cards, sets a property (moving the card) and deletes it', async ({ page }) => {
	await openView(page, 'By status')
	const idea = column(page, 'idea').getByTestId('card')
	const n = await idea.count()
	await idea.first().click({ button: 'right' })
	await page.getByTestId('menu-duplicate').click()
	await expect(idea).toHaveCount(n + 1)
	await idea.first().click({ button: 'right' })
	await page.getByTestId('menu-edit-property').click()
	await page.getByTestId('menu-edit-status').click()
	await page.getByTestId('bulk-editor').getByRole('option', { name: 'Planned' }).click()
	await expect(column(page, 'planned').getByTestId('card')).toHaveCount(1)
	await column(page, 'planned').getByTestId('card').click({ button: 'right' })
	await page.getByTestId('menu-delete').click()
	await expect(column(page, 'planned').getByTestId('card')).toHaveCount(0)
})

test('a row opens as a page with its properties and a page to write in, kept when it closes', async ({ page }) => {
	await openView(page, 'Feature list')
	const item = page.getByTestId('list-item').nth(2)
	await item.dblclick({ position: { x: 300, y: 30 } })
	const pane = page.getByTestId('item-page')
	await expect(pane).toBeVisible()
	await expect(page.getByTestId('page-title')).toHaveValue('Fill handle stretches the selection')

	await page.getByTestId('page-title').fill('Fill handle, renamed')
	await page.keyboard.press('Enter')
	await expect(item).toContainText('Fill handle, renamed')
	await page.keyboard.type('Some notes about it')
	await expect(page.locator('.pm-doc')).toContainText('Some notes about it')

	await page.getByTestId('page-prop-effort').click()
	await page.keyboard.type('8')
	await page.keyboard.press('Enter')
	await expect(page.getByTestId('page-prop-effort')).toContainText('8')

	await page.getByTestId('page-next').click()
	await expect(page.getByTestId('page-title')).toHaveValue('Shift-arrows stretch a range')
	await expect(page.locator('.pm-doc')).not.toContainText('Some notes')
	await page.getByTestId('page-close').click()
	await item.click()
	await page.keyboard.press('Enter')
	await expect(page.locator('.pm-doc')).toContainText('Some notes about it')

	await page.getByTestId('page-mode').click()
	await expect(page.getByTestId('list')).toBeHidden()
	await page.getByTestId('page-close').click()
	await expect(page.getByTestId('list')).toBeVisible()
})

test('a table value has a menu, and the title opens its row', async ({ page }) => {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	const cell = page.locator('[data-cell][data-row="f3"][data-field="area"]')
	await cell.click({ button: 'right' })
	await expect(page.getByTestId('context-menu')).toBeVisible()
	await page.getByTestId('menu-insert-below').click()
	await expect(page.getByTestId('cell').locator('input, textarea').first()).toBeFocused()
	await page.keyboard.press('Escape')
	const title = page.locator('[data-cell][data-row="f5"][data-field="feature"]')
	await title.hover()
	await title.getByTestId('open-row').click()
	await expect(page.getByTestId('page-title')).toHaveValue('Select all with ⌘A')
})

test('a property edited in the page keeps its place, shows the field look, and opens its options', async ({ page }) => {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('[data-cell][data-row="f2"][data-field="feature"]').hover()
	await page.locator('[data-cell][data-row="f2"][data-field="feature"]').getByTestId('open-row').click()
	const pane = page.getByTestId('item-page')
	// A number is typed where it was shown (at the start), under the field's neutral frame, not the keyboard ring.
	await pane.getByTestId('page-prop-effort').click()
	const field = pane.locator('dd[data-field="effort"] input')
	await expect(field).toBeFocused()
	const look = await field.evaluate((el) => {
		const s = getComputedStyle(el)
		return { align: s.textAlign, width: s.outlineWidth, ring: s.outlineColor === getComputedStyle(document.documentElement).getPropertyValue('--parasol-focus-ring-color') }
	})
	expect(look.align).toBe('start')
	expect(look.width).toBe('1px')
	expect(look.ring).toBe(false)
	await page.keyboard.press('Escape')
	// The choice list ends with Edit options, which opens the options with a colour grid.
	await pane.getByTestId('page-prop-area').click()
	await pane.getByTestId('edit-options').click()
	const rows = page.getByTestId('option-row')
	await expect(rows).toHaveCount(9)
	await rows.first().getByTestId('option-hue').click()
	await page.getByRole('radio', { name: 'Pink' }).click()
	await page.keyboard.press('Escape')
	await page.getByTestId('option-add').click()
	await rows.last().getByTestId('option-name').fill('Brand new')
	await page.getByTestId('options-save').click()
	await pane.getByTestId('page-prop-area').click()
	await expect(pane.getByRole('option', { name: 'Brand new' })).toBeVisible()
})

test('the Calculated group folds, and stays folded on every page of the view, after a reload too', async ({ page }) => {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	const title = page.locator('[data-cell][data-row="f2"][data-field="feature"]')
	await title.hover()
	await title.getByTestId('open-row').click()
	const pane = page.getByTestId('item-page')
	const toggle = pane.getByTestId('page-calculated-toggle')
	await expect(toggle).toHaveAttribute('aria-expanded', 'true')
	await expect(pane.locator('dd[data-field="picture"]')).toBeVisible()
	// From the keyboard: it's a button.
	await toggle.focus()
	await page.keyboard.press('Enter')
	await expect(toggle).toHaveAttribute('aria-expanded', 'false')
	await expect(pane.locator('dd[data-field="picture"]')).toHaveCount(0)
	await pane.getByTestId('page-next').click()
	await expect(pane.getByTestId('page-calculated-toggle')).toHaveAttribute('aria-expanded', 'false')
	await page.reload()
	// The page is still open after the reload, beside the view's list (ViewConfig.sidePeek).
	await expect(page.getByTestId('item-page')).toBeVisible()
	await expect(page.getByTestId('page-calculated-toggle')).toHaveAttribute('aria-expanded', 'false')
	await page.getByTestId('page-calculated-toggle').click()
	await expect(page.locator('dd[data-field="picture"]')).toBeVisible()
})

test('the Properties fold away under their heading, from the keyboard, and stay folded after a reload', async ({ page }) => {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	const title = page.locator('[data-cell][data-row="f2"][data-field="feature"]')
	await title.hover()
	await title.getByTestId('open-row').click()
	const pane = page.getByTestId('item-page')
	const toggle = pane.getByTestId('page-properties-toggle')
	await expect(toggle).toHaveAttribute('aria-expanded', 'true')
	await expect(pane.locator('.parasol-fields dt').first()).toBeVisible()
	const before = await pane.locator('.pm-doc').boundingBox()
	await toggle.focus()
	await page.keyboard.press('Enter')
	await expect(toggle).toHaveAttribute('aria-expanded', 'false')
	await expect(pane.locator('.parasol-fields')).toHaveCount(0)
	// Folded, the heading says how many there are, and the page's text comes up under it.
	await expect(toggle).toContainText(/Properties\s*\d+/)
	expect((await pane.locator('.pm-doc').boundingBox())!.y).toBeLessThan(before!.y)
	await pane.getByTestId('page-next').click()
	await expect(pane.getByTestId('page-properties-toggle')).toHaveAttribute('aria-expanded', 'false')
	await page.reload()
	// The page is still open after the reload, beside the view's list (ViewConfig.sidePeek).
	await expect(page.getByTestId('item-page')).toBeVisible()
	await expect(page.getByTestId('page-properties-toggle')).toHaveAttribute('aria-expanded', 'false')
	await page.getByTestId('page-properties-toggle').press('Space')
	await expect(page.getByTestId('page-properties-toggle')).toHaveAttribute('aria-expanded', 'true')
	await expect(page.locator('[data-testid="item-page"] .parasol-fields dt').first()).toBeVisible()
})

// Rule 91: an empty view offers its first row in place, and New row once there's one.
test('an empty view shows Add row in place of an empty message', async ({ page }) => {
	await page.goto('/#/perf?rows=0')
	const add = page.getByRole('button', { name: 'Add row' })
	await expect(add).toBeVisible()
	await expect(page.getByText('No rows yet')).toHaveCount(0)
	for (const kind of ['List', 'Gallery']) {
		await pickLayout(page, kind)
		await expect(page.getByRole('button', { name: 'Add row' })).toBeVisible()
		await expect(page.getByText('No rows yet')).toHaveCount(0)
	}
	await pickLayout(page, 'Table')
	// Esc with nothing typed drops the row Add row just made: the view is empty again.
	await page.getByRole('button', { name: 'Add row' }).click()
	await page.keyboard.press('Escape')
	await expect(page.locator('[data-row-id]')).toHaveCount(0)
	await expect(page.getByTestId('new-row')).toContainText('Add row')
	// Esc after typing keeps the title and the row.
	await page.getByRole('button', { name: 'Add row' }).click()
	await page.keyboard.type('First')
	await page.keyboard.press('Escape')
	await expect(page.locator('[data-row-id]')).toHaveCount(1)
	await expect(page.getByTestId('new-row')).toContainText('New row')
})

markKnown()
