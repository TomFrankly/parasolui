// Markup's Style panel: a number scrubs by dragging its name, the page follows, and the panel
// scrolls inside a short window with its header in place. No sweep covers a dev overlay's panel.
import { expect, test, type Locator, type Page } from '@playwright/test'

async function openStyle(page: Page) {
	await page.goto('/#/solo/part:markupmode')
	await page.getByTestId('markup-example-toggle').click()
	await page.getByTestId('markup-tool-style').click()
	await page.getByText('Weekly summary', { exact: true }).click()
	const panel = page.getByTestId('markup-style')
	await expect(panel).toBeVisible()
	return panel
}

/** Drags a row's name `dx` pixels to the right. */
async function scrubName(page: Page, row: Locator, dx: number) {
	const name = row.locator('.parasol-setting-name').first()
	await name.scrollIntoViewIfNeeded()
	const box = (await name.boundingBox())!
	const x = box.x + box.width / 2
	const y = box.y + box.height / 2
	await page.mouse.move(x, y)
	await page.mouse.down()
	await page.mouse.move(x + dx / 2, y, { steps: 4 })
	await page.mouse.move(x + dx, y, { steps: 4 })
	await page.mouse.up()
}

const title = (page: Page) => page.getByText('Weekly summary', { exact: true })
const px = (page: Page, prop: string) => title(page).evaluate((el, p) => Number.parseFloat(getComputedStyle(el).getPropertyValue(p)), prop)

test('dragging a property’s name scrubs it, and the page follows', async ({ page }) => {
	const panel = await openStyle(page)

	const size = panel.getByTestId('markup-style-font-size')
	const field = size.getByRole('spinbutton', { name: 'Size' })
	const before = Number(await field.inputValue())
	await scrubName(page, size, 12)
	await expect(field).toHaveValue(String(before + 12))
	expect(await px(page, 'font-size')).toBe(before + 12)
	await expect(size.locator('.parasol-setting')).toHaveAttribute('data-changed')

	// Padding's sides, apart: drag Top.
	await panel.getByTestId('markup-style-padding-independent').click()
	const top = panel.getByTestId('markup-style-padding-top')
	await scrubName(page, top, 10)
	await expect(top.getByRole('spinbutton')).toHaveValue('10')
	expect(await px(page, 'padding-top')).toBe(10)
	expect(await px(page, 'padding-bottom')).toBe(0)

	// A double-click on the name goes back to the page's own value; the row's mark goes with it.
	await size.locator('.parasol-setting-name').first().dblclick()
	await expect(field).toHaveValue(String(before))
	await expect(size.locator('.parasol-setting')).not.toHaveAttribute('data-changed')
	expect(await px(page, 'font-size')).toBe(before)
})

test('the panel scrolls inside a short window, its header in place', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 600 })
	const panel = await openStyle(page)
	const box = (await panel.boundingBox())!
	expect(box.y).toBeGreaterThanOrEqual(0)
	expect(box.y + box.height).toBeLessThanOrEqual(600)

	const body = panel.getByTestId('markup-style-body')
	const { scrollHeight, clientHeight } = await body.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }))
	expect(scrollHeight).toBeGreaterThan(clientHeight)

	const handle = panel.getByTestId('markup-style-handle')
	const headerAt = (await handle.boundingBox())!.y
	await body.hover()
	await page.mouse.wheel(0, 4000)
	await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
	await expect(panel.getByTestId('markup-style-group-overflow')).toBeInViewport()
	expect((await handle.boundingBox())!.y).toBe(headerAt)
	await expect(panel.getByTestId('markup-style-search')).toBeVisible()
})

test('the search finds any CSS property', async ({ page }) => {
	const panel = await openStyle(page)
	await panel.getByTestId('markup-style-search').fill('outline')
	await expect(panel.getByTestId('markup-style-outline-style')).toBeVisible()
	await expect(panel.getByTestId('markup-style-group-layout')).toHaveCount(0)
	await panel.getByTestId('markup-style-search').fill('tracking')
	await expect(panel.getByTestId('markup-style-letter-spacing')).toBeVisible()
})
