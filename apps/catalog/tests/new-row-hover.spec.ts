// A view's New row shows its whole hover fill: nothing else paints over its top edge (issue #29,
// where a grouped list's sticky group heading drew its background over the row under it).
import { expect, test, type Locator, type Page } from '@playwright/test'
import { settingsPage } from './views-helpers'

async function openView(page: Page, name: string) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText(name, { exact: true }).first().click()
}

async function groupBy(page: Page, field: string) {
	await settingsPage(page, 'group')
	await page.getByTestId('group-field').click()
	await page.getByTestId(`group-by-${field}`).click()
	await page.getByTestId('settings-close').click()
}

/**
 * Hovers each target, centered in its scroller, and lists the ones whose top edge, sides or bottom
 * edge something else draws over (the element on top at that point isn't the target or inside it).
 */
async function covered(page: Page, targets: Locator) {
	const found: string[] = []
	const n = await targets.count()
	expect(n).toBeGreaterThan(0)
	for (let i = 0; i < n; i++) {
		const t = targets.nth(i)
		await t.evaluate((el) => el.scrollIntoView({ block: 'center' }))
		await t.hover()
		const over = await t.evaluate((el) => {
			const r = el.getBoundingClientRect()
			const xs = [r.left + 8, r.left + r.width / 2, r.right - 8]
			const ys = [r.top + 1, r.top + r.height / 2, r.bottom - 1]
			for (const y of ys)
				for (const x of xs) {
					const top = document.elementFromPoint(x, y)
					if (top && !el.contains(top)) return `${Math.round(y - r.top)}px down: ${top.className || top.tagName}`
				}
			return ''
		})
		if (over) found.push(`${i}: ${over}`)
	}
	return found
}

test('the list New row isn’t covered, ungrouped or under a group heading', async ({ page }) => {
	await openView(page, 'Feature list')
	await expect(page.getByTestId('list-item').first()).toBeVisible()
	expect(await covered(page, page.getByTestId('list-new'))).toEqual([])
	await groupBy(page, 'status')
	await expect(page.getByTestId('list-group').first()).toBeVisible()
	// Status has empty groups, whose New row sits right under the heading.
	expect(await covered(page, page.getByTestId('list-new'))).toEqual([])
	// A group's first item is under its heading too. Each group's own first item (not a CSS
	// :first-of-type, which a spacer or pending row before it would leave matching nothing).
	const groups = page.getByTestId('list-group')
	const firsts: string[] = []
	let checked = 0
	for (let i = 0; i < (await groups.count()); i++) {
		const g = groups.nth(i)
		const items = g.locator('.dv-items > [data-testid="list-item"]')
		const count = parseInt((await g.locator('.parasol-group-count').textContent()) ?? '', 10)
		expect(count, `group ${i}'s count`).not.toBeNaN()
		if (!count) continue
		checked++
		// A group with items draws at least its first one; finding none is a failure, not a pass.
		await expect(items.first(), `group ${i} has ${count} items`).toBeAttached()
		firsts.push(...(await covered(page, items.first())).map((f) => `group ${i} ${f}`))
	}
	expect(checked).toBeGreaterThan(0)
	expect(firsts).toEqual([])
})

test('the board New rows aren’t covered', async ({ page }) => {
	await openView(page, 'By status')
	await expect(page.getByTestId('board-column').first()).toBeVisible()
	expect(await covered(page, page.getByTestId('board-new'))).toEqual([])
})

test('the table New row isn’t covered', async ({ page }) => {
	await openView(page, 'All features')
	await expect(page.getByTestId('table')).toBeVisible()
	expect(await covered(page, page.getByTestId('new-row'))).toEqual([])
})
