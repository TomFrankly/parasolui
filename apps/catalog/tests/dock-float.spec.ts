import { expect, test } from '@playwright/test'

// A DockPane gives way before the main area does, and a `float` one lies over the main
// area once even its minimum would eat into the main area's room; Escape closes it.
test('a float DockPane docks while there is room, then floats over the main area', async ({ page }) => {
	await page.goto('/#/solo/part:dockpane')
	const row = page.getByTestId('dock-float-row')
	const dock = row.locator('[data-parasol-dock]')
	const size = (w: number) => row.evaluate((el, width) => ((el as HTMLElement).style.width = `${width}px`), w)
	const box = () => dock.evaluate((el) => Math.round(el.getBoundingClientRect().width))

	await size(700)
	await expect(dock).not.toHaveAttribute('data-floating')
	await expect.poll(box).toBe(260)
	// Center first: the pane shrinks toward its minimum so the main area keeps its 240px.
	await size(460)
	await expect.poll(box).toBe(460 - 2 - 240)
	await expect(dock).not.toHaveAttribute('data-floating')
	// Too narrow even at its minimum: it floats at its own width, over the main area's edge.
	await size(400)
	await expect(dock).toHaveAttribute('data-floating', 'true')
	await expect.poll(box).toBe(260)
	await expect(dock).toHaveCSS('position', 'absolute')
	// Escape from inside it closes it.
	await dock.getByRole('button', { name: 'Close' }).focus()
	await page.keyboard.press('Escape')
	await expect(dock).not.toHaveAttribute('data-open')
	await row.getByRole('button', { name: 'Show the inspector' }).click()
	// Widened again, it docks back in place.
	await size(700)
	await expect(dock).not.toHaveAttribute('data-floating')
	await expect.poll(box).toBe(260)
})

// Rule 95: a window-filling shell locks the page, and a shut pane's grip never pokes out.
test('the catalog page never scrolls, and a shut pane\'s grip stays inside its row', async ({ page }) => {
	await page.goto('/#/parts')
	const root = () =>
		page.evaluate(() => {
			const s = getComputedStyle(document.documentElement)
			const el = document.scrollingElement!
			return { overflow: s.overflow, overscroll: s.overscrollBehavior, x: el.scrollWidth - innerWidth, y: el.scrollHeight - innerHeight }
		})
	await expect.poll(root).toEqual({ overflow: 'hidden', overscroll: 'none', x: 0, y: 0 })
	// The float example's inspector, shut at the row's end: its grip lies inside the row.
	await page.goto('/#/solo/part:dockpane')
	const row = page.getByTestId('dock-float-row')
	await row.locator('[data-parasol-dock]').getByRole('button', { name: 'Close' }).click()
	const poke = () => row.evaluate((el) => Math.round(el.querySelector('.parasol-dock-grip')!.getBoundingClientRect().right - el.getBoundingClientRect().right))
	await expect.poll(poke).toBeLessThanOrEqual(0)
	await expect.poll(root).toEqual({ overflow: 'hidden', overscroll: 'none', x: 0, y: 0 })
})

// Two DockPanes in one row share it. The one opened last keeps its width; the other gives
// way down to its minimum, and gets its width back when the newer one closes. No room even then:
// the newer one stays shut and says so.
test('two DockPanes share the row: the one opened last keeps its width', async ({ page }) => {
	await page.goto('/#/solo/part:dockpane')
	const row = page.getByTestId('dock-pair-row')
	const [nav, right] = [row.locator('[data-parasol-dock][data-side="start"]'), row.locator('[data-parasol-dock][data-side="end"]')]
	const size = (w: number) => row.evaluate((el, width) => ((el as HTMLElement).style.width = `${width}px`), w)
	const box = (l: typeof nav) => () => l.evaluate((el) => Math.round(el.getBoundingClientRect().width))
	const inner = 720 - 2

	await size(720)
	await expect.poll(box(nav)).toBe(360)
	await row.getByRole('button', { name: 'Show inspector' }).click()
	await expect(right).toHaveAttribute('data-open', 'true')
	await expect.poll(box(right)).toBe(240)
	// The navigator narrows so the main area keeps its 200.
	await expect.poll(box(nav)).toBe(inner - 200 - 240)
	await row.getByRole('button', { name: 'Hide inspector' }).click()
	await expect.poll(box(nav)).toBe(360)

	// Too narrow for both minimums (140 + 180 + 200): the inspector stays shut and says so.
	await size(500)
	await row.getByRole('button', { name: 'Show inspector' }).click()
	await expect(right).not.toHaveAttribute('data-open')
	await expect(row.getByRole('status')).toHaveText('No room for the inspector')
})
