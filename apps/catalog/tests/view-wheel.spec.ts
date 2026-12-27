import { expect, test, type Locator, type Page } from '@playwright/test'

// A data view stops the wheel at its ends (overscroll-behavior: none) only while it scrolls. Grown
// to fit its rows inside a page that scrolls, it has nothing to scroll, and the wheel over a row
// scrolls the page. Run on ViewHost's example, whose views sit in the solo page's scroll.
// The kit's lists stop it too, except in an embedded DesktopShell, where it goes on to the page.
const open = async (page: Page) => {
	await page.goto('/#/solo/part:viewhost')
	await expect(page.getByTestId('example-app-row').getByText('Groceries')).toBeVisible()
	return page.getByTestId('solo')
}

const top = (el: Locator) => el.evaluate((e) => e.scrollTop)

/** Wheels down over the middle of `over`, a tick at a time, and lets the scroll settle. */
async function wheelOver(page: Page, over: Locator, ticks = 4) {
	await over.scrollIntoViewIfNeeded()
	const box = (await over.boundingBox())!
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	for (let i = 0; i < ticks; i++) await page.mouse.wheel(0, 100)
	await page.waitForTimeout(300)
}

test('a view that fits its rows lets the wheel over a row scroll the page', async ({ page }) => {
	const solo = await open(page)
	const table = page.getByTestId('visit-view').locator('.dv-scroll')
	await expect(table.getByText('The Great Wave')).toBeVisible()
	// It has nothing to scroll, so it isn't marked and keeps the default overscroll.
	await expect(table).not.toHaveAttribute('data-scrolls-y')
	await expect(table).toHaveCSS('overscroll-behavior-y', 'auto')
	await solo.evaluate((e) => (e.scrollTop = 0))
	const before = await top(solo)
	await wheelOver(page, table.getByText('The Great Wave'))
	expect(await top(solo)).toBeGreaterThan(before)
})

test('a view that scrolls itself still stops the wheel at its end', async ({ page }) => {
	const solo = await open(page)
	const list = page.locator('.dv-list[data-scrolls-y]').first()
	await expect(list).toHaveCSS('overscroll-behavior-y', 'none')
	await list.scrollIntoViewIfNeeded()
	await list.evaluate((e) => (e.scrollTop = e.scrollHeight))
	const before = await top(solo)
	await wheelOver(page, list)
	// At its end: the list stays there and the page doesn't move.
	expect(await list.evaluate((e) => Math.ceil(e.scrollTop + e.clientHeight) >= e.scrollHeight)).toBe(true)
	expect(await top(solo)).toBe(before)
})

for (const embedded of [true, false]) {
	test(`a list at its end ${embedded ? 'scrolls the page on in an embedded shell' : 'stops the wheel in any other shell'}`, async ({ page }) => {
		await page.goto(`/#/perf?rows=100&part=embedded${embedded ? '' : '&embedded=0'}`)
		const around = page.getByTestId('page')
		for (const list of [page.locator('.embed .parasol-list'), page.locator('.embed .parasol-source-list')]) {
			await expect(list).toHaveCSS('overscroll-behavior', embedded ? 'auto' : 'none')
			// To its end, which moves off as the icon list measures the rows it draws.
			let end = 0
			await expect
				.poll(async () => {
					const was = end
					end = await list.evaluate((e) => ((e.scrollTop = e.scrollHeight), e.scrollTop))
					return end > 0 && end === was
				}, { intervals: [200] })
				.toBe(true)
			await around.evaluate((e) => (e.scrollTop = 0))
			await wheelOver(page, list)
			expect((await top(around)) > 0).toBe(embedded)
		}
	})
}
