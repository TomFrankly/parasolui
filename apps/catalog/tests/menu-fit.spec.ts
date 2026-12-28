// Rule 115.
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

/** The kit's menu cap in px on this page: 20rem, or the window less 1rem. */
const menuCap = (page: Page) => page.evaluate(() => Math.min(20 * parseFloat(getComputedStyle(document.documentElement).fontSize), innerWidth - 16))

async function openMenu(page: Page, trigger: Locator) {
	await trigger.click()
	const menu = page.locator('[data-parasol-menu]').last()
	await expect(menu).toBeVisible()
	// Settled, not finished: a focus border that turns back halfway cancels its animation.
	await menu.evaluate((el) => Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)))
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
		// Layout type opens a gallery of cards (TilePicker), not a menu of rows: its cards' names are GalleryPicker's to fit.
		const triggers = panel.locator('button[aria-haspopup]:not([data-testid="layout-kind"])')
		const count = await triggers.count()
		expect(count).toBeGreaterThan(2)
		const problems: string[] = []
		const cap = await menuCap(page)
		for (let i = 0; i < count; i++) {
			const trigger = triggers.nth(i)
			if (!(await trigger.isVisible())) continue
			const name = (await trigger.getAttribute('aria-label')) ?? (await trigger.textContent())?.trim()
			const menu = await openMenu(page, trigger)
			for (const p of await cut(menu)) problems.push(`${name}: ${p}`)
			const width = (await menu.boundingBox())!.width
			if (width > cap + 1) problems.push(`${name}: ${Math.round(width)}px wide`)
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
	await menu.evaluate((m) => {
		const p = document.createElement('p')
		p.textContent = 'Puts every property back in one list and leaves only Content. Nothing changes for anyone until you apply.'
		m.append(p)
	})
	const after = (await menu.boundingBox())!
	expect(Math.round(after.width)).toBe(Math.round(before))
	expect(after.height).toBeGreaterThan(0)
})

test('A menu stops at the menu cap; a long user-created name ends in "…" on one line and shows whole in a tooltip', async ({ page }) => {
	const long = 'A view with a name far too long for any menu to show in one line'
	await page.route('**/__catalog/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	const tooltip = page.getByRole('tooltip')

	let menu = await openMenu(page, page.getByTestId('views-menu'))
	await menu.getByTestId('view-rename').locator('[data-slot="menu-item-text"]').hover()
	await page.waitForTimeout(1000)
	await expect(tooltip, 'a name that fits has no tooltip').toHaveCount(0)
	await menu.getByTestId('view-rename').click()
	await page.getByTestId('view-name').fill(long)
	await page.getByTestId('view-name').press('Enter')

	menu = await openMenu(page, page.getByTestId('views-menu'))
	expect((await menu.boundingBox())!.width).toBeLessThanOrEqual((await menuCap(page)) + 1)
	const rename = menu.getByTestId('view-rename')
	const name = rename.locator('[data-slot="menu-item-text"]')
	await expect(name).toHaveText(long)
	expect(await name.evaluate((el) => el.scrollWidth > el.clientWidth && getComputedStyle(el).textOverflow === 'ellipsis'), 'cut with "…"').toBe(true)
	const short = (await menu.getByTestId('outside-change').boundingBox())!.height
	expect(Math.round((await rename.boundingBox())!.height), 'one line').toBe(Math.round(short))
	const gaps = await name.evaluate((el) => {
		const box = el.getBoundingClientRect()
		return [box.left - el.previousElementSibling!.getBoundingClientRect().right, el.nextElementSibling!.getBoundingClientRect().left - box.right]
	})
	expect(gaps.map(Math.round), 'quote marks touch the name').toEqual([0, 0])
	await name.hover()
	await expect(tooltip).toHaveText(long, { timeout: 3000 })
	await page.screenshot({ path: 'test-results/menu-fit-long-name.png' })

	await page.keyboard.press('Escape')
	await expect(tooltip).toHaveCount(0)
	await page.getByTestId('views-menu').focus()
	await page.keyboard.press('Enter')
	for (let i = 0; i < 6 && !(await rename.evaluate((el) => el.hasAttribute('data-highlighted'))); i++) await page.keyboard.press('ArrowDown')
	await expect(rename).toHaveAttribute('data-highlighted', '')
	await expect(tooltip, 'shows from the keys').toHaveText(long, { timeout: 3000 })
	const fits = menu.getByTestId('outside-change')
	for (let i = 0; i < 6 && !(await fits.evaluate((el) => el.hasAttribute('data-highlighted'))); i++) await page.keyboard.press('ArrowDown')
	await expect(tooltip, 'gone on a row that fits').toHaveCount(0)
})

test("A menu of radio rows (a column's summary) fits its options, within the menu cap", async ({ page }) => {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await expect(page.getByTestId('table')).toBeVisible()
	const menu = await openMenu(page, page.locator('[data-testid^="summary-"]').first())
	await expect(menu.getByRole('menuitemradio').first()).toBeVisible()
	expect(await cut(menu)).toEqual([])
	expect((await menu.boundingBox())!.width).toBeLessThanOrEqual((await menuCap(page)) + 1)
})

test("A Select's list is as wide as its options up to the menu cap; an option cut there ends in \"…\" and shows whole in a tooltip", async ({ page }) => {
	const long = 'Five things to try in your first week, and where to find each one'
	await page.goto('/#/solo/part:select')
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', 'part:select', { timeout: 20_000 })
	const trigger = page.getByTestId('select-long')
	const menu = await openMenu(page, trigger)
	const width = (await menu.boundingBox())!.width
	expect(width).toBeGreaterThan((await trigger.boundingBox())!.width)
	expect(width).toBeLessThanOrEqual((await menuCap(page)) + 1)
	expect(await cut(menu)).toEqual([`row "${long}"`])
	const name = menu.getByRole('option', { name: long }).locator('[data-slot="menu-item-text"]')
	expect(await name.evaluate((el) => getComputedStyle(el).textOverflow), 'cut with "…"').toBe('ellipsis')
	const tooltip = page.getByRole('tooltip')
	await menu.getByRole('option', { name: 'Welcome aboard' }).locator('[data-slot="menu-item-text"]').hover()
	await page.waitForTimeout(1000)
	await expect(tooltip, 'an option that fits has no tooltip').toHaveCount(0)
	await name.hover()
	await expect(tooltip).toHaveText(long, { timeout: 3000 })
})
