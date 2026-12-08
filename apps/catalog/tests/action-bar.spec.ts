// ActionBar on a small picture: under twice the bar's width its actions fold into one ⋯ menu
// that lists each with its icon, label and shortcut; a wide picture shows every button.
import { expect, test } from '@playwright/test'

test('a small picture folds its bar into ⋯, whose menu runs the actions; a wide one shows them all', async ({ page }) => {
	await page.goto('/#/solo/part:actionbar')
	const wide = page.getByTestId('action-bar-dunes')
	await page.getByRole('figure', { name: 'Dunes' }).hover()
	await expect(wide).toBeVisible()
	await expect(wide).not.toHaveAttribute('data-folded')
	await expect(wide.getByRole('button')).toHaveCount(3)

	const small = page.getByTestId('action-bar-small')
	await page.getByRole('figure', { name: 'Thumbnail' }).hover()
	await expect(small).toHaveAttribute('data-folded', '')
	await expect(small.getByRole('button')).toHaveCount(1)
	await page.getByTestId('action-bar-small-more').click()
	const menu = page.getByTestId('action-bar-small-menu')
	await expect(menu.getByRole('menuitem')).toHaveText([/Expand/, /Download/, /Copy image/])
	// The bar stays shown while its menu is open, though the pointer has left the picture.
	await expect(small).toHaveCSS('opacity', '1')
	await menu.getByRole('menuitem', { name: /Copy image/ }).click()
	await expect(page.getByText('Last: Copy image: Dunes')).toBeVisible()
})
