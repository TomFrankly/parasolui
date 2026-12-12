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

test('the font list floats over the panel, fits its names and draws each in its own font', async ({ page }) => {
	const panel = await openStyle(page)
	const field = panel.getByTestId('markup-font')
	const below = panel.getByTestId('markup-style-font-size')
	await below.scrollIntoViewIfNeeded()
	const belowAt = (await below.boundingBox())!.y
	const fieldBox = (await field.boundingBox())!

	await field.click()
	const list = page.getByRole('listbox', { name: 'Fonts' })
	await expect(list.getByTestId('markup-font-option').first()).toBeVisible()
	// The rows below the field don't move: the list floats.
	expect((await below.boundingBox())!.y).toBe(belowAt)
	const listBox = (await list.boundingBox())!
	expect(listBox.width).toBeGreaterThan(fieldBox.width)
	// Over the panel, not under it: the point of the list where it overlaps the panel is the list's.
	const panelBox = (await panel.boundingBox())!
	const onTop = await page.evaluate(
		([x, y]) => !!document.elementFromPoint(x, y)?.closest('[role=listbox]'),
		[listBox.x + 10, Math.min(listBox.y + listBox.height, panelBox.y + panelBox.height) - 10]
	)
	expect(onTop).toBe(true)

	// The names in view: none cut off, each drawn in its own font once loaded, and only the
	// rows in view loaded.
	const inView = await list.evaluate((el) => {
		const box = el.getBoundingClientRect()
		return [...el.querySelectorAll<HTMLElement>('[data-testid=markup-font-option]')]
			.filter((n) => n.getBoundingClientRect().bottom <= box.bottom)
			.map((n) => ({ family: n.textContent!.trim(), cut: n.scrollWidth > n.clientWidth, font: n.style.fontFamily }))
	})
	expect(inView.length).toBeGreaterThan(4)
	for (const row of inView) {
		expect(row.cut, row.family).toBe(false)
		expect(row.font, row.family).toContain(row.family)
	}
	await expect
		.poll(() => page.evaluate((families) => families.every((f) => document.fonts.check(`16px "${f}"`, f)), inView.slice(0, 5).map((r) => r.family)), { timeout: 10_000 })
		.toBe(true)
	const loaded = await page.evaluate(() => document.querySelectorAll('link[href*="fonts.googleapis.com"][href*="text="]').length)
	expect(loaded).toBeLessThanOrEqual(inView.length + 2)

	// Keys: the arrow tries a font on the part, Enter picks it, and the list closes.
	await page.keyboard.press('ArrowDown')
	const tried = await title(page).evaluate((el) => getComputedStyle(el).fontFamily)
	await page.keyboard.press('Enter')
	await expect(list).toHaveCount(0)
	await expect(field).toContainText(tried.split(',')[0].replace(/["']/g, ''))
})

test('the panel stops at 900px on a tall window', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 1400 })
	const panel = await openStyle(page)
	expect((await panel.boundingBox())!.height).toBeLessThanOrEqual(900)
})

test('an auto margin shows as auto, each side on one row with its name', async ({ page }) => {
	await page.goto('/#/solo/part:markupmode')
	// A centered box: its side margins are auto.
	await title(page).evaluate((el) => el.parentElement!.setAttribute('style', 'display: block; width: 240px; margin: 0 auto'))
	await page.getByTestId('markup-example-toggle').click()
	await page.getByTestId('markup-tool-style').click()
	await title(page).click()
	const panel = page.getByTestId('markup-style')
	await panel.getByRole('button', { name: 'Style its parent' }).click()
	const right = panel.getByTestId('markup-style-margin-right')
	await expect(right.getByRole('textbox')).toHaveValue('auto')
	await expect(panel.getByTestId('markup-style-margin-top').getByRole('spinbutton')).toHaveValue('0')
	// Every row, the sides' too, has its name and its field on one line.
	await panel.getByTestId('markup-style-padding-independent').click()
	await panel.getByTestId('markup-style-border-radius-independent').click()
	const wrapped = await panel.evaluate((el) =>
		[...el.querySelectorAll('.parasol-setting')]
			.filter((row) => {
				const name = row.querySelector('.parasol-setting-name')!.getBoundingClientRect()
				const control = row.querySelector('.parasol-setting-control')!.getBoundingClientRect()
				return control.height > 0 && Math.abs(name.top + name.height / 2 - (control.top + control.height / 2)) > 4
			})
			.map((row) => row.querySelector('.parasol-setting-name')!.textContent)
	)
	expect(wrapped).toEqual([])
})

test('a group’s heading stays whole at the top while its rows scroll', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 600 })
	const panel = await openStyle(page)
	const body = panel.getByTestId('markup-style-body')
	await body.evaluate((el) => (el.scrollTop = 140))
	const bodyTop = (await body.boundingBox())!.y
	// The groups still in view: none has its heading cut by the top of the list.
	const headings = await body.evaluate((el) =>
		[...el.querySelectorAll('section')].filter((s) => s.getBoundingClientRect().bottom > el.getBoundingClientRect().top + 40).map((s) => s.querySelector('button')!.getBoundingClientRect().top)
	)
	for (const top of headings) expect(top).toBeGreaterThanOrEqual(bodyTop - 0.5)
	// The search's magnifier sits before its placeholder, not over it.
	const search = panel.getByTestId('markup-style-search')
	const icon = (await search.locator('xpath=..').locator('svg').first().boundingBox())!
	const padStart = await search.evaluate((el) => el.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(el).paddingInlineStart))
	expect(icon.x + icon.width).toBeLessThanOrEqual(padStart)
})

test('every class the panel uses has its CSS (the app loads markup.css)', async ({ page }) => {
	const panel = await openStyle(page)
	await panel.getByTestId('markup-style-padding-independent').click()
	const missing = await page.evaluate(() => {
		const selectors: string[] = []
		const walk = (rules: CSSRuleList) => {
			for (const r of rules) {
				if (r instanceof CSSStyleRule) selectors.push(r.selectorText)
				if ('cssRules' in r) walk((r as CSSGroupingRule).cssRules)
			}
		}
		for (const s of document.styleSheets) walk(s.cssRules)
		const all = selectors.join('\n')
		const used = new Set<string>()
		for (const el of document.querySelectorAll('[data-testid=markup-style], [data-testid=markup-style] *')) el.classList.forEach((c) => used.add(c))
		// Markers the kit's own styles or scripts look for, and Svelte's scoping hashes, carry no rule of their own.
		return [...used].filter((c) => !/^(parasol-|iconify|s-|group\/)/.test(c) && !all.includes('.' + CSS.escape(c)))
	})
	expect(missing).toEqual([])
})
