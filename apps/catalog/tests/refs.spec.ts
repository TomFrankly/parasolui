import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'

async function openView(page: Page, name: string) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText(name, { exact: true }).first().click()
}

test('a ref shows what it points at, marks a gone one, and opens through the app', async ({ page }) => {
	await openView(page, 'Feature list')
	// The fourth feature points at the table, the selection and a part that's gone.
	await page.getByTestId('list-item').nth(3).dblclick({ position: { x: 300, y: 30 } })
	const parts = page.locator('[data-testid="item-page"] dd[data-field="parts"]')
	await expect(parts).toContainText('Selection')
	await expect(parts.locator('.dv-ref.gone')).toHaveText('part:old-grid')
	await parts.getByRole('button', { name: 'Table' }).click()
	await expect(page.locator('[data-toast-title]', { hasText: 'Would open Table' })).toBeVisible()
})

test('a ref is typed as a name the app finds, or as an id', async ({ page }) => {
	await openView(page, 'Feature list')
	await page.getByTestId('list-item').first().dblclick({ position: { x: 300, y: 30 } })
	await page.getByTestId('page-prop-parts').click()
	await expect(page.getByRole('textbox', { name: 'Parts' })).toBeFocused()
	await page.keyboard.press('ControlOrMeta+a')
	await page.keyboard.type('board, system:undo')
	await page.keyboard.press('Enter')
	const parts = page.locator('[data-testid="item-page"] dd[data-field="parts"]')
	await expect(parts.locator('.dv-ref')).toHaveText(['Board', 'Undo'])
})

test('a change from outside the app shows in the views', async ({ page }) => {
	await openView(page, 'By status')
	const done = page.locator('[data-testid="board-column"][data-key="done"] [data-title]')
	const before = await done.count()
	await page.getByTestId('views-menu').click()
	await page.getByTestId('outside-change').click()
	await expect(page.getByText('was marked done outside the app')).toBeVisible()
	await expect(done).toHaveCount(before + 1)
})

markKnown()
