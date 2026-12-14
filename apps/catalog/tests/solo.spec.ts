import { expect, test } from '@playwright/test'

test('an example opens alone, with no catalog around it', async ({ page }) => {
	await page.goto('/#/solo/part:dialog')
	const solo = page.getByTestId('solo')
	await expect(solo).toHaveAttribute('data-entry', 'part:dialog')
	await expect(solo.getByRole('button', { name: 'Rename flow' })).toBeVisible()
	await expect(page.getByText('Foundations')).toHaveCount(0)
	await expect(page).toHaveTitle('Dialog · Parasol UI')
	await expect(page).toHaveURL(/#\/solo\/part:dialog$/)
})

test('a theme in the address is shown and not remembered', async ({ page }) => {
	await page.goto('/#/solo/part:button?theme=nordDark')
	await expect(page.locator('html')).toHaveClass(/parasol-nordDark/)
	expect(await page.evaluate(() => localStorage.getItem('parasol-catalog:theme'))).not.toContain('nordDark')
})

test('an entry without an example says so', async ({ page }) => {
	await page.goto('/#/solo/token:radius.sm')
	await expect(page.getByTestId('solo-missing')).toBeVisible()
})

test("an entry's page links to its example alone", async ({ page }) => {
	await page.goto('/#/part/part:dialog')
	// A cold first load of the whole catalog can take longer than an assertion's own wait.
	await page.getByTestId('open-solo').waitFor()
	await expect(page.getByTestId('open-solo')).toHaveAttribute('href', /#\/solo\/part:dialog$/)
})
