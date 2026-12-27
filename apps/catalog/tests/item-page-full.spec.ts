import { expect, test, type Page } from '@playwright/test'
import { STARTER } from './views-helpers'
import { clippedSurfaces, markPopups, opened, squareSurfaces } from './examples'

/**
 * A row opened as a whole page, its picture field changed in place, and long
 * unbroken titles in cards and list rows.
 */
async function fresh(page: Page) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
}
async function openPage(page: Page, row: string) {
	const title = page.locator(`[data-cell][data-row="${row}"][data-field="feature"]`)
	await title.hover()
	await title.getByTestId('open-row').click()
	await expect(page.getByTestId('item-page')).toBeVisible()
}
test('a mouse’s click in the page’s side margin, beside its text or under its end, puts no caret and adds no line', async ({ page }) => {
	await page.setViewportSize({ width: 1500, height: 900 })
	await fresh(page)
	await openPage(page, 'f2')
	const pane = page.getByTestId('item-page')
	await pane.getByTestId('page-mode').click()
	const text = pane.locator('.ProseMirror')
	await expect(text).toBeVisible()
	const before = await text.innerHTML()
	const scroll = pane.locator('.dv-scroll')
	// Under the end in the text's own column, a click does add a line: the editor's (paragraph/click-below.ts).
	for (const spot of ['beside', 'under'] as const) {
		const at = await scroll.evaluate(async (scroll, spot) => {
			await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})))
			scroll.scrollTop = scroll.scrollHeight
			const box = scroll.getBoundingClientRect()
			const text = scroll.querySelector('.ProseMirror')!.getBoundingClientRect()
			return { x: box.left + 12, y: spot === 'beside' ? (Math.max(text.top, box.top) + text.bottom) / 2 : box.bottom - 12 }
		}, spot)
		expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.className, at), spot).toMatch(/dv-scroll|dv-inner/)
		await page.mouse.click(at.x, at.y)
		// Time for a caret or a line that shouldn't come.
		await page.waitForTimeout(200)
		await expect.soft(text, spot).not.toBeFocused({ timeout: 1000 })
		expect.soft(await text.innerHTML(), spot).toBe(before)
	}
})

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

for (const [width, height] of [
	[1500, 900],
	[390, 844],
]) {
	test(`as a page at ${width}px the title never scrolls or clips, and numbers start where the other values do`, async ({ page }) => {
		await page.setViewportSize({ width, height })
		await fresh(page)
		await openPage(page, 'f2')
		const pane = page.getByTestId('item-page')
		if (width >= 600) await pane.getByTestId('page-mode').click()
		const title = pane.getByTestId('page-title')
		// Descenders and a long run: "y", "g", "p" below the line, and a file name with no spaces.
		await title.fill('Quirky typography: jumpy glyphs in long_unbroken_file_name_for_testing.png')
		await page.keyboard.press('Enter')
		const box = await title.evaluate((el: HTMLTextAreaElement) => {
			const s = getComputedStyle(el)
			return { sh: el.scrollHeight, ch: el.clientHeight, sw: el.scrollWidth, cw: el.clientWidth, line: parseFloat(s.lineHeight), size: parseFloat(s.fontSize) }
		})
		expect(box.sh).toBeLessThanOrEqual(box.ch + 1)
		expect(box.sw).toBeLessThanOrEqual(box.cw + 1)
		expect(box.line).toBeGreaterThanOrEqual(box.size)
		// No sideways scroll on the page.
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)

		const starts = await pane.evaluate((el) => {
			const leftOf = (field: string) => {
				// Where its first letter is drawn.
				const walk = document.createTreeWalker(el.querySelector(`dd[data-field="${field}"]`)!, NodeFilter.SHOW_TEXT)
				let node = walk.nextNode()
				while (node && !node.textContent?.trim()) node = walk.nextNode()
				const r = document.createRange()
				r.selectNodeContents(node!)
				return r.getBoundingClientRect().left
			}
			return { effort: leftOf('effort'), phase: leftOf('phase'), label: leftOf('label') }
		})
		expect(Math.abs(starts.effort - starts.label)).toBeLessThanOrEqual(2)
		expect(Math.abs(starts.phase - starts.label)).toBeLessThanOrEqual(2)
	})
}

test('a picture field takes a pasted, picked or removed picture', async ({ page }) => {
	await fresh(page)
	await openPage(page, 'f2')
	const slot = page.getByTestId('page-image-screenshot')
	await expect(slot).toBeVisible()
	await expect(slot.locator('img')).toHaveCount(0)

	// Paste: a ClipboardEvent carrying a picture file, on the focused slot.
	await slot.focus()
	await slot.evaluate((el, png) => {
		const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0))
		const data = new DataTransfer()
		data.items.add(new File([bytes], 'shot.png', { type: 'image/png' }))
		el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
	}, PNG)
	await expect(slot.locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/)

	// Remove, then pick a file.
	// Its actions are the ActionBar on the picture: hover shows it; a small picture folds them into ⋯.
	await slot.locator('img').hover()
	const bar = page.getByTestId('page-image-screenshot-bar')
	await expect(bar).toBeVisible()
	if (await bar.getAttribute('data-folded') !== null) {
		await page.getByTestId('page-image-screenshot-bar-more').click()
	}
	await page.getByTestId('page-image-screenshot-bar-remove').click()
	await expect(slot.locator('img')).toHaveCount(0)
	await slot.locator('input[type=file]').setInputFiles({ name: 'picked.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') })
	await expect(slot.locator('img')).toBeVisible()

	// The calculated Picture has no slot: it stays a muted value.
	await expect(page.getByTestId('page-image-picture')).toHaveCount(0)
})

test('a long unbroken title wraps at its separators in a card and a list row, shown whole, never widening it', async ({ page }) => {
	await page.setViewportSize({ width: 1200, height: 900 })
	await fresh(page)
	const name = 'csm_01_Zamora_offices_Glass_box_with_a_very_long_unbroken_file_name_final_v2_and_more_parts_that_run_well_past_two_lines.jpg'
	await openPage(page, 'f1')
	await page.getByTestId('page-title').fill(name)
	await page.keyboard.press('Enter')
	await page.getByTestId('page-close').click()

	for (const view of ['Gallery', 'List']) {
		await page.locator('.parasol-desktop').getByText(STARTER[view], { exact: true }).first().click()
		const item = page.locator(view === 'Gallery' ? '[data-testid="card"]' : '[data-testid="list-item"]').filter({ hasText: 'csm_01' }).first()
		await expect(item).toBeVisible()
		const m = await item.evaluate((el) => {
			const t = el.querySelector('[data-testid="title-text"]')!
			const lh = parseFloat(getComputedStyle(t).lineHeight) || 20
			return { sw: el.scrollWidth, cw: el.clientWidth, lines: Math.round(t.getBoundingClientRect().height / lh), wbr: t.querySelectorAll('wbr').length, cut: t.scrollHeight > t.clientHeight + 1, clamp: getComputedStyle(t).webkitLineClamp }
		})
		expect(m.sw, view).toBeLessThanOrEqual(m.cw + 1)
		expect(m.wbr, view).toBeGreaterThan(0)
		// The whole title shows, however many lines it takes (no clamp).
		// A card is narrow, so the name takes more than two lines there.
		if (view === 'Gallery') expect(m.lines, view).toBeGreaterThan(2)
		expect(m.cut, view).toBe(false)
		expect(m.clamp, view).toBe('none')
	}
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
})

test("every cell and property editor opens whole, with the theme's corners", async ({ page }) => {
	// Short enough that the lower properties' pickers reach past the pane's bottom.
	await page.setViewportSize({ width: 1100, height: 560 })
	await fresh(page)
	const problems: string[] = []
	/** Opens an editor with `open`, notes a square or clipped popup it brings, and closes it. */
	const check = async (name: string, open: () => Promise<unknown>) => {
		await markPopups(page)
		await open()
		await page.waitForTimeout(200)
		// The date editor's panel is a group, not a popup role.
		const editors = opened(page).or(page.locator('[data-testid="date-editor"] > :visible'))
		for (const p of await squareSurfaces(page, editors)) problems.push(`${name}: ${p}`)
		for (const p of await clippedSurfaces(page, editors)) problems.push(`${name}: ${p}`)
		for (let i = 0; i < 2 && (await opened(page).count()); i++) await page.keyboard.press('Escape')
	}
	const cells = page.locator('[data-cell][data-row="f2"]')
	await expect(cells.first()).toBeVisible()
	for (const field of await cells.evaluateAll((els) => els.map((el) => el.getAttribute('data-field')!))) {
		await check(`cell ${field}`, () => page.locator(`[data-cell][data-row="f2"][data-field="${field}"]`).click({ position: { x: 20, y: 10 } }))
		await page.keyboard.press('Escape')
	}
	await openPage(page, 'f2')
	const values = page.getByTestId('item-page').locator('dd[data-field] [data-parasol-field]')
	for (const field of await values.evaluateAll((els) => els.map((el) => el.closest('dd')!.getAttribute('data-field')!))) {
		await check(`property ${field}`, () => page.getByTestId('item-page').locator(`dd[data-field="${field}"] [data-parasol-field]`).click())
	}
	// A narrow pane inset from the window's edge (a page that shows the app in a frame), and a
	// choice with long names: the picker is wider than what's left of the pane to its right.
	await page.addStyleTag({ content: '.parasol-dock-clip { margin-right: 420px !important }' })
	const status = page.getByTestId('item-page').locator('dd[data-field="status"] [data-parasol-field]')
	const find = page.getByPlaceholder('Find or add an option')
	for (const name of ['A rather long option name that keeps going', 'Another long option, for the ends']) {
		if (!(await find.isVisible())) await status.click()
		await find.fill(name)
		await page.keyboard.press('Enter')
		await expect(page.getByTestId('item-page').locator('dd[data-field="status"]')).toContainText(name)
	}
	if (await find.isVisible()) await page.keyboard.press('Escape')
	await check('property status, long names in a narrow inset pane', () => status.click())
	expect(problems, problems.join('\n')).toEqual([])
})
