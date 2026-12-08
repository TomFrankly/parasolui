import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { eachOpened } from './examples'

// The shell's landmarks. a11y.spec.ts leaves out the rules about a whole page's
// structure, since an example isn't a page; here the page is the solo page (the kit's shell around
// one example), so they apply: everything sits in a landmark, menus and lists open in the popup
// layer included (axe `region`), and there is one main landmark.

const RULES = ['region', 'landmark-one-main', 'landmark-no-duplicate-main', 'landmark-main-is-top-level', 'skip-link', 'bypass']

async function axe(page: Page, state: string) {
	const { violations } = await new AxeBuilder({ page }).withRules(RULES).analyze()
	return violations.flatMap((v) => v.nodes.map((n) => `${state}: ${v.id} ${n.target.join(' ')}`))
}

// Examples whose menus, lists and sheets open in the popup layer, which axe flagged outside any landmark.
for (const id of ['part:dropdownmenu', 'part:select', 'part:combobox', 'part:contextmenu', 'part:sheet', 'part:picturepicker']) {
	test(`${id}: what it opens sits in a landmark`, async ({ page }) => {
		await page.goto(`/#/solo/${id}`)
		await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', id)
		const found = await axe(page, 'as loaded')
		await eachOpened(page, async (name) => {
			found.push(...(await axe(page, `with "${name}" open`)))
		})
		expect(found, found.join('\n')).toEqual([])
	})
}

test('the popup layer is a landmark only while something is open in it', async ({ page }) => {
	await page.goto('/#/solo/part:dropdownmenu')
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', 'part:dropdownmenu')
	const layer = page.locator('.parasol-desktop-layer').last()
	await expect(layer).not.toHaveAttribute('role')
	await page.locator('[data-testid="solo"] [aria-haspopup="menu"]').first().click()
	await expect(page.getByRole('menu')).toBeVisible()
	await expect(layer).toHaveAttribute('role', 'region')
	await expect(layer).toHaveAttribute('aria-label', 'Popups')
	await page.keyboard.press('Escape')
	await expect(page.getByRole('menu')).toHaveCount(0)
	await expect(layer).not.toHaveAttribute('role')
})

test('the first Tab is "Skip to content", which moves focus to the main landmark', async ({ page }) => {
	await page.goto('/#/solo/part:button')
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', 'part:button')
	await page.keyboard.press('Tab')
	const link = page.getByRole('link', { name: 'Skip to content' })
	await expect(link).toBeFocused()
	// Shown while it has focus, out of sight otherwise.
	expect((await link.boundingBox())!.width).toBeGreaterThan(40)
	await page.keyboard.press('Enter')
	// The solo page brings its own <main>, so the shell leaves the landmark to it and skips to it.
	await expect(page.getByRole('main')).toBeFocused()
	await expect(page).toHaveURL(/#\/solo\/part:button$/)
	expect((await link.boundingBox())!.width).toBeLessThanOrEqual(1)
	await page.keyboard.press('Tab')
	expect(await page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true)
})
