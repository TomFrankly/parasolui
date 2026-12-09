// Every picker on SourceGrid (IconPicker, PicturePicker, SourceBrowser) fills its rows: the space
// after the last column, to the scroll bar or the edge, is the same as before the first, at any width.
import { expect, test, type Page } from '@playwright/test'
import { fixmeKnown } from './fixme'

/** The gaps before the first tile and after the last in the grid's first row. */
async function gaps(page: Page, width: number): Promise<{ left: number; right: number }> {
	await page.evaluate((w) => {
		const host = document.querySelector<HTMLElement>('.parasol-source-browser')!.parentElement!
		host.style.width = `${w}px`
		host.style.maxWidth = 'none'
	}, width)
	await page.waitForTimeout(150)
	return page.evaluate(() => {
		const list = document.querySelector<HTMLElement>('.parasol-source-list')!
		const row = list.querySelector<HTMLElement>('.parasol-source-row')!
		const tiles = [...row.querySelectorAll<HTMLElement>('.parasol-source-tile')]
		const box = list.getBoundingClientRect()
		const first = tiles[0].getBoundingClientRect()
		const last = tiles.at(-1)!.getBoundingClientRect()
		return { left: first.left - box.left, right: box.left + list.clientWidth - last.right }
	})
}

for (const id of ['part:iconpicker', 'part:picturepicker', 'part:sourcebrowser']) {
	test(`${id}: the rows fill the width, with no gap left over after the last column`, async ({ page }) => {
		await page.goto(`/#/solo/${id}`)
		await expect(page.locator('.parasol-source-tile').first()).toBeVisible()
		for (const width of [280, 301, 333, 352, 397, 430]) {
			const { left, right } = await gaps(page, width)
			expect(Math.abs(right - left), `${id} at ${width}px: ${left}px before the first column, ${right}px after the last`).toBeLessThanOrEqual(1)
		}
	})
}

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
