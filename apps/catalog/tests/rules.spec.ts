import { expect, test, type Page } from '@playwright/test'

const cell = (page: Page, row: string, field: string) => page.locator(`[data-cell][data-row="${row}"][data-field="${field}"]`)

async function open(page: Page) {
	await page.goto('/#/rule')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:rules-view'))
	await page.reload()
	await expect(page.getByTestId('table')).toBeVisible()
}

test('the rules are a read-only data view: nothing types, adds or deletes', async ({ page }) => {
	await open(page)
	await expect(page.getByTestId('new-row')).toHaveCount(0)
	// A click selects; no editor opens and no fill handle shows.
	await cell(page, 'rule:8', 'name').click({ position: { x: 20, y: 10 } })
	await expect(cell(page, 'rule:8', 'name')).toHaveClass(/focus/)
	await expect(page.getByTestId('table').locator('textarea, input:not([type="checkbox"])')).toHaveCount(0)
	await expect(page.getByTestId('fill-handle')).toHaveCount(0)
	await cell(page, 'rule:8', 'name').click({ button: 'right' })
	await expect(page.getByTestId('menu-open')).toBeVisible()
	for (const id of ['menu-rename', 'menu-clear', 'menu-duplicate', 'menu-delete']) await expect(page.getByTestId(id)).toHaveCount(0)
	await page.keyboard.press('Escape')
	// The view still sorts and groups.
	await page.getByTestId('header-menu-group').click()
	await page.getByRole('menuitem', { name: 'Group by this' }).click()
	await expect(page.getByTestId('group-Checked by review')).toBeVisible()
})

test('an opened rule shows the catalog’s own entry page, at its address, and steps through the view', async ({ page }) => {
	await open(page)
	await cell(page, 'rule:8', 'name').hover()
	await cell(page, 'rule:8', 'name').getByTestId('open-row').click()
	await expect(page).toHaveURL(/#\/rule\/rule:8$/)
	await expect(page.getByRole('heading', { name: 'Text fields are monochrome' })).toBeVisible()
	await expect(page.getByTestId('item-page')).toHaveCount(0)
	await page.getByRole('button', { name: 'Next' }).click()
	await expect(page).toHaveURL(/#\/rule\/rule:9$/)
	// An address opens its rule.
	await page.goto('/#/rule/rule:23')
	await page.reload()
	await expect(page.getByRole('heading', { name: /Every tooltip is the kit Tooltip/ })).toBeVisible()
	// A check named in Checked by opens that check, in the checks' own list. That's in the table,
	// which shows as a list while a rule is open beside it (ViewConfig.sidePeek), so the rule closes first.
	await page.getByRole('region', { name: /Every tooltip is the kit Tooltip/ }).getByRole('button', { name: 'Close', exact: true }).click()
	await cell(page, 'rule:23', 'checks').locator('.dv-ref').first().click()
	await expect(page).toHaveURL(/#\/check\/check:/)
})
