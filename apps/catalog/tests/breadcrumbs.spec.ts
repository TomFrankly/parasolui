import { expect, test, type Page } from '@playwright/test'

// part:breadcrumbs: as the row narrows the places above shrink first and the last keeps its width;
// a cut place shows its title in a tooltip; the last one renames in place from the keyboard.
const open = async (page: Page) => {
	await page.goto('/#/solo/part:breadcrumbs')
	const demo = page.getByTestId('breadcrumbs-demo')
	await expect(demo.getByRole('navigation', { name: 'Breadcrumbs' })).toBeVisible()
	return demo
}

/** Each crumb's width and whether its title is cut, in order. */
const crumbs = (page: Page) =>
	page.getByTestId('breadcrumbs-item').evaluateAll((els) =>
		els.map((el) => {
			const text = el.querySelector<HTMLElement>('.parasol-crumb-text')!
			return { width: el.getBoundingClientRect().width, cut: text.scrollWidth > text.clientWidth }
		}),
	)

test('narrowed, the places above shrink first and the last keeps its width', async ({ page }) => {
	const demo = await open(page)
	const wide = await crumbs(page)
	expect(wide.every((c) => !c.cut)).toBe(true)
	await demo.evaluate((el) => (el.style.width = '640px'))
	await expect.poll(async () => (await crumbs(page)).slice(0, -1).some((c) => c.cut)).toBe(true)
	const narrow = await crumbs(page)
	// The last is whole and as wide as it was.
	expect(narrow.at(-1)!.cut).toBe(false)
	expect(narrow.at(-1)!.width).toBeCloseTo(wide.at(-1)!.width, 0)
	// A cut place shows its whole title in a tooltip.
	const i = narrow.findIndex((c) => c.cut)
	await page.getByTestId('breadcrumbs-item').nth(i).hover()
	await expect(page.getByRole('tooltip')).toBeVisible()
})

test('the last crumb renames from the keyboard: F2, Enter keeps it, Escape puts it back, focus comes back', async ({ page }) => {
	const demo = await open(page)
	const here = demo.locator('[aria-current="location"]')
	await here.focus()
	await page.keyboard.press('F2')
	const field = page.getByTestId('breadcrumbs-rename')
	await expect(field).toBeFocused()
	await field.fill('Transcripts')
	await page.keyboard.press('Enter')
	await expect(here).toHaveText('Transcripts')
	await expect(here).toBeFocused()
	await page.keyboard.press('Enter')
	await expect(field).toBeFocused()
	await field.fill('Something else')
	await page.keyboard.press('Escape')
	await expect(here).toHaveText('Transcripts')
	await expect(here).toBeFocused()
})
