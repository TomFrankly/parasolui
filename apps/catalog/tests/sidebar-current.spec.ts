// The sidebar marks one row as the open page, and a Foundations family opens as itself:
// - the Pages tree's rows are current only while Pages is open, and don't scroll the sidebar to
//   themselves from another view;
// - switching family opens the new one at its top and never puts the old family's token in the address.
import { expect, test } from '@playwright/test'

test('only the open view’s row is current: no page row is, away from Pages', async ({ page }) => {
	await page.goto('/#/motion')
	const sidebar = page.locator('.parasol-sidebar').first()
	const motion = sidebar.getByRole('button', { name: 'Motion' }).first()
	await expect(motion).toHaveAttribute('aria-current', 'page')
	await expect(sidebar.locator('[aria-current="page"]')).toHaveCount(1)
	// The Pages section isn't open, so its tree hasn't scrolled the sidebar away from Motion.
	await page.waitForTimeout(300)
	await expect(motion).toBeInViewport()
	// Opening Pages makes its open page current instead.
	await page.goto('/#/pages/wiki')
	await expect(sidebar.locator('[aria-current="page"]')).toHaveCount(1)
	await expect(motion).not.toHaveAttribute('aria-current', 'page')
})

test('switching Foundations family opens it at the top, with only its own entry in the address', async ({ page }) => {
	await page.goto('/#/elevation/token:shadow.alpha.4')
	const list = page.locator('.specimens')
	await expect(list.locator('[role="option"]').first()).toBeVisible()
	await list.evaluate((el) => (el.scrollTop = el.scrollHeight))
	expect(await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
	const old = new URL(page.url()).hash.split('/')[2]
	expect(old).toMatch(/^token:/)
	// Every address the window takes on the way.
	await page.evaluate(() => {
		const seen: string[] = ((window as unknown as { seen: string[] }).seen = [])
		const replace = history.replaceState.bind(history)
		history.replaceState = (d, u, url) => (url && seen.push(String(url)), replace(d, u, url))
	})
	await page.locator('.parasol-sidebar').first().getByRole('button', { name: 'Motion' }).first().click()
	await expect(page).toHaveURL(/#\/motion\/token:/)
	const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen)
	expect(seen.filter((u) => u.includes(old))).toEqual([])
	await expect.poll(() => page.locator('.specimens').evaluate((el) => el.scrollTop)).toBe(0)
})
