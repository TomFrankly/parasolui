// Values and the view around them: long unbroken text wraps at its separators,
// a date field shows a timestamp with its time, and a source that can't add rows shows the app's
// own empty state in place of the layout.
import { expect, test } from '@playwright/test'

test('BreakText wraps a long file name inside its box, at its separators', async ({ page }) => {
	await page.goto('/#/solo/part:breaktext')
	const box = page.getByTestId('breaktext-wrapped').locator('.parasol-break-text').first()
	await expect(box).toHaveText('csm_01_Zamora_offices_Glass_box.jpg')
	await expect(box.locator('wbr')).toHaveCount(6)
	// Nothing sticks out of its 12rem box.
	const fits = await box.evaluate((el) => el.parentElement!.scrollWidth <= el.parentElement!.clientWidth)
	expect(fits).toBe(true)
})

test('a date field holding ISO timestamps shows each with its time', async ({ page }) => {
	await page.goto('/#/perf?rows=3&time=1')
	await page.reload()
	await expect(page.getByTestId('perf')).toBeVisible()
	const cell = page.getByRole('gridcell').filter({ hasText: /2026/ }).first()
	await expect(cell).toHaveText(/\d{1,2}:27/)
})

test('a source that can’t add rows shows the app’s empty state when it has none', async ({ page }) => {
	await page.goto('/#/perf?rows=0&add=0&empty=1')
	await page.reload()
	await expect(page.getByTestId('view-empty')).toBeVisible()
	await expect(page.getByText('No favorites yet')).toBeVisible()
	await expect(page.getByText('No rows yet')).toHaveCount(0)
	// The toolbar stays, so the view can still be changed.
	await expect(page.getByTestId('view-options')).toBeVisible()

	// A source that can add keeps rule 91's Add row instead.
	await page.goto('/#/perf?rows=0&empty=1')
	await page.reload()
	await expect(page.getByTestId('view-empty')).toHaveCount(0)
	await expect(page.getByRole('button', { name: 'Add row' }).first()).toBeVisible()
})
