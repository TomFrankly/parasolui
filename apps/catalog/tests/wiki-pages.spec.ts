// The Pages section opens its pages in the same shell as a data view's row page (PageShell):
// its cover resizes from its bottom edge and keeps the height after a reload. Its sidebar rows keep
// their hover face while the caret is pointed at, the caret with a smaller highlight of its own.
// Both need the museum data (MUSEUM_DIR); without it they're skipped.
import { expect, test, type Page } from '@playwright/test'

const SHOTS = process.env.SHOTS

async function open(page: Page, id: string) {
	await page.goto(`/#/pages/${id}`)
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:pages'))
	await page.reload()
	const ready = await Promise.race([
		page.getByTestId('page-hero').waitFor().then(() => true),
		page.getByText('The museum data isn’t on this computer').waitFor().then(() => false),
	])
	test.skip(!ready, 'no museum data')
}

test('a page opens in the data view page shell, and its cover height survives a reload', async ({ page }) => {
	await open(page, 'book-16917')
	const shell = page.getByTestId('pages')
	// The shell's parts, as a data view's row page has them.
	await expect(shell.locator('.dv-bar')).toBeVisible()
	await expect(shell.locator('.dv-inner .dv-icon img')).toBeVisible()
	await expect(shell.getByTestId('page-title')).toHaveValue(/^Art$/)
	const hero = shell.getByTestId('page-hero')
	const before = (await hero.boundingBox())!.height
	await hero.hover()
	const edge = shell.getByTestId('page-hero-resize')
	const b = (await edge.boundingBox())!
	await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
	await page.mouse.down()
	await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - 120, { steps: 8 })
	await page.mouse.up()
	await expect.poll(async () => (await hero.boundingBox())!.height).toBeLessThan(before - 80)
	const after = Math.round((await hero.boundingBox())!.height)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/pages-cover-resized.png` })
	await page.reload()
	await expect(page.getByTestId('page-hero')).toBeVisible()
	await expect.poll(async () => Math.round((await page.getByTestId('page-hero').boundingBox())!.height)).toBe(after)
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/pages-cover-after-reload.png` })
})

test('pointing at a row’s caret keeps the row highlighted, with the caret’s own highlight on top', async ({ page }) => {
	await open(page, 'wiki')
	// A parent row that isn't the open page (the open one keeps its selected fill whole, rule 6).
	const row = page.locator('[data-page-row][aria-expanded]:not([data-active])').first()
	const caret = row.locator('xpath=following-sibling::button[contains(@class, "parasol-sidebar-disclose")]')
	await row.hover()
	const rowBg = await row.evaluate((el) => getComputedStyle(el).backgroundColor)
	expect(rowBg).not.toBe('rgba(0, 0, 0, 0)')
	await caret.hover()
	await expect.poll(() => row.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(rowBg)
	const inner = await caret.evaluate((el) => {
		const s = getComputedStyle(el, '::before')
		return { bg: s.backgroundColor, h: parseFloat(s.height), rowH: el.getBoundingClientRect().height }
	})
	expect(inner.bg).not.toBe('rgba(0, 0, 0, 0)')
	expect(inner.h).toBeLessThan(inner.rowH)
	if (SHOTS) await page.locator('.parasol-sidebar').first().screenshot({ path: `${SHOTS}/sidebar-caret-hover.png` })
})
