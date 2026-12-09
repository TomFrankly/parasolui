// Rule 115: a menu fits its kit labels and placeholder whole, stops at 20rem, and cuts user text with a tooltip.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { STARTER, pickLayout, settingsPage } from './views-helpers'

async function layoutSettings(page: Page, layout: 'Gallery' | 'List') {
	await page.route('**/__catalog/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText(STARTER.Gallery, { exact: true }).first().click()
	if (layout === 'List') await pickLayout(page, 'List')
	await settingsPage(page, 'layout')
}

/** The open menu's texts that don't fit: a row's label or the search field's placeholder. */
function cut(menu: Locator) {
	return menu.evaluate((surface) => {
		const found: string[] = []
		for (const el of surface.querySelectorAll<HTMLElement>('[role="option"] *, [role^="menuitem"] *')) {
			if (el.children.length || !el.textContent?.trim()) continue
			if (el.scrollWidth > el.clientWidth + 1) found.push(`row "${el.textContent.trim()}"`)
		}
		const ctx = document.createElement('canvas').getContext('2d')!
		for (const input of surface.querySelectorAll<HTMLInputElement>('input[placeholder]')) {
			const s = getComputedStyle(input)
			ctx.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
			const room = input.getBoundingClientRect().width - ['borderLeftWidth', 'borderRightWidth', 'paddingLeft', 'paddingRight'].reduce((sum, k) => sum + parseFloat(s[k as 'paddingLeft']), 0)
			if (ctx.measureText(input.placeholder).width > room + 1) found.push(`placeholder "${input.placeholder}"`)
		}
		return found
	})
}

/** A menu's widest (rule 115): 20rem at the catalog's 16px root. */
const MAX = 320

async function openMenu(page: Page, trigger: Locator) {
	await trigger.click()
	const menu = page.locator('[data-parasol-menu]').last()
	await expect(menu).toBeVisible()
	// Wait out the open motion (it scales from 0.96), so sizes are the menu's own.
	await page.waitForTimeout(250)
	return menu
}

test('The Card preview picker shows "First image in page" whole, and its placeholder fits', async ({ page }) => {
	await layoutSettings(page, 'Gallery')
	const menu = await openMenu(page, page.getByTestId('cards-cover'))
	await page.screenshot({ path: 'test-results/menu-fit-card-preview.png' })
	await expect(menu.getByTestId('cards-cover-image')).toHaveText('First image in page')
	expect(await cut(menu)).toEqual([])
})

for (const layout of ['Gallery', 'List'] as const) {
	test(`Every picker in a ${layout.toLowerCase()}'s Layout settings fits its options and placeholder`, async ({ page }) => {
		await layoutSettings(page, layout)
		const panel = page.getByTestId('settings-panel').first()
		const triggers = panel.locator('button[aria-haspopup]')
		const count = await triggers.count()
		expect(count).toBeGreaterThan(2)
		const problems: string[] = []
		for (let i = 0; i < count; i++) {
			const trigger = triggers.nth(i)
			if (!(await trigger.isVisible())) continue
			const name = (await trigger.getAttribute('aria-label')) ?? (await trigger.textContent())?.trim()
			const menu = await openMenu(page, trigger)
			for (const p of await cut(menu)) problems.push(`${name}: ${p}`)
			const width = (await menu.boundingBox())!.width
			if (width > MAX + 1) problems.push(`${name}: ${Math.round(width)}px wide`)
			await page.keyboard.press('Escape')
			await expect(menu).toBeHidden()
		}
		expect(problems).toEqual([])
	})
}

test('A picker keeps its opening width while you filter, so an end-aligned one keeps its left edge', async ({ page }) => {
	await layoutSettings(page, 'Gallery')
	const menu = await openMenu(page, page.getByTestId('cards-cover'))
	const box = async () => (await menu.boundingBox())!
	const opened = await box()
	for (const typed of ['None', 'zzz', '']) {
		await page.keyboard.press('ControlOrMeta+a')
		await page.keyboard.type(typed)
		await page.waitForTimeout(100)
		const now = await box()
		expect(Math.round(now.x), `left edge after "${typed}"`).toBe(Math.round(opened.x))
		expect(Math.round(now.width), `width after "${typed}"`).toBe(Math.round(opened.width))
	}
})

test("A note in a menu wraps to the rows' width; it never widens the menu", async ({ page }) => {
	await page.goto('/#/views')
	const menu = await openMenu(page, page.getByTestId('view-more').first())
	const before = (await menu.boundingBox())!.width
	// A note like Customize layout's (LayoutBar, LayoutTabsBar): a paragraph after the rows.
	await menu.evaluate((m) => {
		const p = document.createElement('p')
		p.textContent = 'Puts every property back in one list and leaves only Content. Nothing changes for anyone until you apply.'
		m.append(p)
	})
	const after = (await menu.boundingBox())!
	expect(Math.round(after.width)).toBe(Math.round(before))
	expect(after.height).toBeGreaterThan(0)
})

test('A menu stops at 20rem; a long user-created name ends in "…" on one line and shows whole in a tooltip', async ({ page }) => {
	const long = 'A view with a name far too long for any menu to show in one line'
	await page.route('**/__catalog/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	const tooltip = page.getByRole('tooltip')

	// A name that fits shows no tooltip.
	let menu = await openMenu(page, page.getByTestId('views-menu'))
	await menu.getByTestId('view-rename').locator('[data-slot="menu-item-text"]').hover()
	await page.waitForTimeout(1000)
	await expect(tooltip).toHaveCount(0)
	await menu.getByTestId('view-rename').click()
	await page.getByTestId('view-name').fill(long)
	await page.getByTestId('view-name').press('Enter')

	menu = await openMenu(page, page.getByTestId('views-menu'))
	expect((await menu.boundingBox())!.width).toBeLessThanOrEqual(MAX + 1)
	const rename = menu.getByTestId('view-rename')
	const name = rename.locator('[data-slot="menu-item-text"]')
	await expect(name).toHaveText(long)
	// Cut with "…", on one line: as tall as a row of short text.
	expect(await name.evaluate((el) => el.scrollWidth > el.clientWidth && getComputedStyle(el).textOverflow === 'ellipsis')).toBe(true)
	const short = (await menu.getByTestId('outside-change').boundingBox())!.height
	expect(Math.round((await rename.boundingBox())!.height)).toBe(Math.round(short))
	// The quote marks touch the name.
	const gaps = await name.evaluate((el) => {
		const box = el.getBoundingClientRect()
		return [box.left - el.previousElementSibling!.getBoundingClientRect().right, el.nextElementSibling!.getBoundingClientRect().left - box.right]
	})
	expect(gaps.map(Math.round)).toEqual([0, 0])
	await name.hover()
	await expect(tooltip).toHaveText(long, { timeout: 3000 })
	await page.screenshot({ path: 'test-results/menu-fit-long-name.png' })

	// From the keyboard: the tooltip follows the highlighted row.
	await page.keyboard.press('Escape')
	await expect(tooltip).toHaveCount(0)
	await page.getByTestId('views-menu').focus()
	await page.keyboard.press('Enter')
	for (let i = 0; i < 6 && !(await rename.evaluate((el) => el.hasAttribute('data-highlighted'))); i++) await page.keyboard.press('ArrowDown')
	await expect(rename).toHaveAttribute('data-highlighted', '')
	await expect(tooltip).toHaveText(long, { timeout: 3000 })
	// A row that fits: no tip.
	const fits = menu.getByTestId('outside-change')
	for (let i = 0; i < 6 && !(await fits.evaluate((el) => el.hasAttribute('data-highlighted'))); i++) await page.keyboard.press('ArrowDown')
	await expect(tooltip).toHaveCount(0)
})

test("A menu of radio rows (a column's summary) fits its options, under 20rem", async ({ page }) => {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await expect(page.getByTestId('table')).toBeVisible()
	const menu = await openMenu(page, page.locator('[data-testid^="summary-"]').first())
	await expect(menu.getByRole('menuitemradio').first()).toBeVisible()
	expect(await cut(menu)).toEqual([])
	expect((await menu.boundingBox())!.width).toBeLessThanOrEqual(MAX + 1)
})
