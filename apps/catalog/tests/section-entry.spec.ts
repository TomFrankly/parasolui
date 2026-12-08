import { expect, test } from '@playwright/test'

// The entry pane belongs to the section. Switching section drops an entry from another one
// and picks the section's first entry instead, lists and Foundations pages alike (rule 48).
// A focused list draws its ring on the selected row, not around the whole pane.

test('switching section replaces an entry from another section', async ({ page }) => {
	await page.goto('/#/theme/theme:sepia')
	await expect(page.getByRole('heading', { name: 'Sepia' })).toBeVisible()
	await page.locator('nav, aside').getByText('Color', { exact: true }).first().click()
	await expect(page).toHaveURL(/#\/colour\/token:/)
	await expect(page.getByRole('heading', { name: 'Sepia' })).toHaveCount(0)
	await expect(page.locator('[role="option"][aria-selected="true"]')).toHaveCount(1)
})

test('an empty draft shows no entry from the last section', async ({ page }) => {
	await page.goto('/#/rule/rule:48')
	await page.locator('nav, aside').getByText('Draft', { exact: true }).first().click()
	await expect(page).toHaveURL(/#\/draft$/)
	await expect(page.getByText('Pick an entry')).toBeVisible()
})

test('a focused list rings the selected row only', async ({ page }) => {
	await page.goto('/#/part')
	const list = page.getByRole('listbox', { name: 'Parts' })
	await expect(list.locator('[data-selected]')).toHaveCount(1)
	await page.getByPlaceholder('Search by name or group').focus()
	await page.keyboard.press('Tab')
	await expect(list).toBeFocused()
	expect(await list.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none')
	const row = list.locator('[data-selected]')
	expect(await row.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid')
	expect(await row.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none')
})
