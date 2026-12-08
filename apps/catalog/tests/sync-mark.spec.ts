// SyncMark (part:syncstatus): a value dims while it saves and comes back once saved. The dim is
// a data attribute on the value's box, not a :has() rule, so adding rows never restyles the table.
import { expect, test } from '@playwright/test'

test('a value dims while it saves, then comes back', async ({ page }) => {
	await page.goto('/#/solo/part:syncstatus')
	const cell = page.locator('[data-cell][data-row="t1"][data-field="effort"]')
	await cell.click()
	await page.keyboard.type('5')
	await page.keyboard.press('Enter')
	await expect(cell).toHaveAttribute('data-sync-pending', '')
	// Dimmed after 300ms (the animation's delay), the mark itself untouched.
	await expect.poll(() => cell.locator('.dv-val').evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(0.6)
	await expect(cell).not.toHaveAttribute('data-sync-pending', { timeout: 5000 })
	expect(await cell.locator('.dv-val').evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1)
})
