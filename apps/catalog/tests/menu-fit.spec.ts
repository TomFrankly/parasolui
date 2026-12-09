// A menu is as wide as its widest option, so a fixed list of choices never cuts one off, and its
// search placeholder fits its field (issue #28: the Card preview picker cut "First image in page"
// to "First image in pa…" and "Find an image property" mid-word). The sweep opens every picker in
// a gallery's and a list's Layout settings and checks each row and placeholder.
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
			await page.keyboard.press('Escape')
			await expect(menu).toBeHidden()
		}
		expect(problems).toEqual([])
	})
}
