import { expect, test, type Locator, type Page } from '@playwright/test'
import { covered, firstIn, groupBy, openView } from './views-helpers'

type Case = { view: string; group?: string; rows: (page: Page) => Promise<Locator[]> }
const all = (page: Page, testid: string) => page.getByTestId(testid).all()

const cases: Record<string, Case> = {
	list: { view: 'Feature list', rows: async (page) => [...(await all(page, 'list-new')), page.getByTestId('list-item').first()] },
	'grouped list': {
		view: 'Feature list',
		group: 'status',
		rows: async (page) => [...(await all(page, 'list-new')), ...(await firstIn(page.getByTestId('list-group'), '[data-testid="list-item"]'))],
	},
	board: { view: 'By status', rows: async (page) => [...(await all(page, 'board-new')), ...(await firstIn(page.getByTestId('board-column'), '[data-testid="card"]'))] },
	table: { view: 'All features', rows: async (page) => [page.getByTestId('new-row'), page.locator('.dv-row[data-row-id]').first()] },
}

for (const [name, { view, group, rows }] of Object.entries(cases))
	test(`nothing covers a hovered row: ${name}`, async ({ page }) => {
		await openView(page, view)
		await expect(page.locator('[data-row-id]').first()).toBeVisible()
		if (group) await groupBy(page, group)
		const targets = await rows(page)
		expect(targets.length).toBeGreaterThan(1)
		expect(await covered(targets)).toEqual([])
	})
