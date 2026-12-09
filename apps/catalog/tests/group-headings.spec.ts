import { expect, test, type Page } from '@playwright/test'
import { groupBy, headingShifts, openView } from './views-helpers'

const catalogView = (name: string, field?: string) => async (page: Page) => {
	await openView(page, name)
	await expect(page.locator('[data-row-id]').first()).toBeVisible()
	if (field) await groupBy(page, field)
}
const readOnly = (kind: string) => async (page: Page) => {
	await page.goto(`/#/perf?rows=3&add=0&kind=${kind}`)
	await expect(page.locator('[data-row-id]').first()).toBeVisible()
	await groupBy(page, 'gen')
}

const cases = [
	{ name: 'list', open: catalogView('Feature list', 'status'), headings: '.dv-ghead' },
	{ name: 'list that can’t add rows', open: readOnly('list'), headings: '.dv-ghead' },
	{ name: 'table', open: catalogView('All features', 'status'), headings: '[data-testid="group-row"]' },
	{ name: 'table that can’t add rows', open: readOnly('table'), headings: '[data-testid="group-row"]' },
	{ name: 'board', open: catalogView('By status'), headings: '.dv-head-row, .dv-strip-row' },
]

for (const { name, open, headings } of cases)
	test(`folding a group moves only the headings below it, by the height of its rows: ${name}`, async ({ page }) => {
		await open(page)
		await expect(page.locator(headings)).not.toHaveCount(0)
		expect(await headingShifts(page.locator(headings))).toEqual([])
	})
