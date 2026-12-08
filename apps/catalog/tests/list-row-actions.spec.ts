// ListPane's row actions: a click on one runs it and leaves the row as it was; a click
// anywhere else on the row picks it. The row (an option) takes the click, so the action's own
// element needs no handler and no role inside the option. On ListRow's example (#/solo/part:listrow).
import { expect, test } from '@playwright/test'

test('a row action runs on a click without picking the row; the rest of the row picks it', async ({ page }) => {
	await page.goto('/#/solo/part:listrow')
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', 'part:listrow')
	const rows = page.getByRole('option')
	await expect(rows.first()).toHaveAttribute('aria-selected', 'true')

	const third = rows.nth(2)
	const star = third.locator('[data-action="star"]')
	await expect(star).toHaveAttribute('data-active', 'true')
	await star.click()
	await expect(star).not.toHaveAttribute('data-active', 'true')
	await expect(third).toHaveAttribute('aria-selected', 'false')
	await expect(rows.first()).toHaveAttribute('aria-selected', 'true')

	const second = rows.nth(1)
	await second.locator('[data-action="star"]').click()
	await expect(second.locator('[data-action="star"]')).toHaveAttribute('data-active', 'true')
	await expect(second).toHaveAttribute('aria-selected', 'false')

	await third.click({ position: { x: 40, y: 10 } })
	await expect(third).toHaveAttribute('aria-selected', 'true')
	await expect(star).not.toHaveAttribute('data-active', 'true')
})
