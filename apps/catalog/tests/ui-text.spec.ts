import { expect, test, type Page } from '@playwright/test'

/** Design rule 107: UI text is never selectable; content and [data-selectable] values are. */
const selected = (page: Page) => page.evaluate(() => window.getSelection()?.toString().trim() ?? '')

test('chrome selects nothing: the sidebar head and a list row', async ({ page }) => {
	await page.setViewportSize({ width: 1400, height: 900 })
	await page.goto('/#/part/button')
	await page.locator('.parasol-sidebar-head').first().waitFor()
	await page.locator('.parasol-sidebar-head').first().click({ clickCount: 3 })
	expect(await selected(page)).toBe('')
	await page.locator('.parasol-sidebar [data-sidebar-item], .parasol-sidebar a, .parasol-sidebar button').nth(2).click({ clickCount: 3 })
	expect(await selected(page)).toBe('')
})

test('rule 107 example: the chrome selects nothing, the marked value selects', async ({ page }) => {
	await page.goto('/#/solo/rule:107')
	const ok = page.getByTestId('rule107-ok')
	await ok.locator('.head').click({ clickCount: 3 })
	expect(await selected(page)).toBe('')
	await ok.locator('[data-selectable]').click({ clickCount: 3 })
	expect(await selected(page)).toBe('~/Writing/Drafts')
	await page.getByTestId('rule107-dont').locator('.head').click({ clickCount: 3 })
	expect(await selected(page)).toBe('Collections')
})

test('a text field still selects', async ({ page }) => {
	await page.goto('/#/solo/part:input')
	const input = page.locator('input[type="text"], input:not([type])').first()
	await input.fill('Some words')
	await input.selectText()
	expect(await input.evaluate((el: HTMLInputElement) => el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0))).toBe('Some words')
})
