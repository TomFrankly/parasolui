import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'
import { barEdges } from '@parasolui/checks/bar-sweep'
import { chooseLayout, settingsPage } from './views-helpers'

async function openView(page: Page, name: string) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText(name, { exact: true }).first().click()
}

test('Properties lists Shown, then Hidden, each in the view’s order; a re-shown property goes back to its place', async ({ page }) => {
	await openView(page, 'All features')
	await settingsPage(page, 'fields')
	const shown = () => page.getByTestId('fields-list').locator('[data-field-row]').evaluateAll((els) => els.map((e) => e.getAttribute('data-field-row')))
	const before = await shown()
	const third = before[2]!
	await page.getByTestId(`eye-${third}`).click()
	await expect(page.getByTestId('fields-hidden')).toBeVisible()
	await expect(page.locator(`[data-hidden-row="${third}"]`)).toBeVisible()
	expect(await shown()).toEqual(before.filter((id) => id !== third))
	await page.getByTestId(`eye-${third}`).click()
	expect(await shown()).toEqual(before)
	// Hide all leaves the primary property; Show all brings every one back.
	await page.getByTestId('hide-all-fields').click()
	expect(await shown()).toHaveLength(1)
	await page.getByTestId('show-all-fields').click()
	expect(await shown()).toEqual(before)
	await expect(page.getByTestId('fields-hidden')).toHaveCount(0)
})

test('the settings panel docks beside the view, drills into pages, and holds the layout’s options', async ({ page }) => {
	await openView(page, 'All features')
	await page.getByTestId('settings-toggle').click()
	const panel = page.getByTestId('settings-panel')
	await expect(panel).toBeVisible()
	await expect(page.getByTestId('settings-layout')).toBeFocused()
	await expect(page.getByTestId('settings-layout')).toContainText('Table')
	// The table's lines between columns are a Layout option, on by default.
	await page.getByTestId('settings-layout').click()
	await expect(panel.getByRole('heading')).toHaveText('Table settings')
	const cell = page.locator('[data-testid=cell]:not(.lastfrozen)').first()
	expect(await cell.evaluate((el) => getComputedStyle(el).borderInlineEndColor)).not.toBe('rgba(0, 0, 0, 0)')
	await page.getByTestId('layout-lines').click()
	await expect.poll(() => cell.evaluate((el) => getComputedStyle(el).borderInlineEndColor)).toBe('rgba(0, 0, 0, 0)')
	// Esc goes back a page, then shuts the panel.
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('settings-layout')).toBeFocused()
	await page.keyboard.press('Escape')
	await expect(panel).toHaveCount(0)
})

test('a list set to rename on click types in the title, and Open beside it opens the item', async ({ page }) => {
	await openView(page, 'Feature list')
	await page.getByTestId('settings-toggle').click()
	await page.getByTestId('settings-layout').click()
	await page.getByTestId('layout-title-renames').click()
	const item = page.getByTestId('list-item').nth(1)
	await item.locator('[data-title] .parasol-break-text').click()
	const field = item.getByRole('textbox', { name: 'Title' })
	await expect(field).toBeFocused()
	await expect(page.getByTestId('item-page')).toHaveCount(0)
	await page.keyboard.press('Escape')
	await item.hover()
	await item.getByTestId('open-item').click()
	await expect(page).toHaveURL(/\/[^/]+\/[^/]+$/)
})

test('Layout settings pick the layout from Layout type, and the frozen edge keeps its rule with lines off', async ({ page }) => {
	await openView(page, 'All features')
	await page.getByTestId('settings-toggle').click()
	await expect(page.getByRole('complementary', { name: 'Customize view' }).getByRole('heading')).toHaveText('Customize view')
	await page.getByTestId('settings-layout').click()
	await expect(page.getByTestId('layout-kind')).toHaveAccessibleName('Layout type: Table')
	// The panel's dropdowns are as tall as the kit Select's trigger (32px), as Layout type is.
	for (const pick of [page.getByTestId('layout-kind'), page.getByTestId('settings-panel').locator('.dvp-pick').first()]) expect((await pick.boundingBox())?.height).toBe(32)
	await page.getByTestId('layout-lines').click()
	const frozen = page.locator('.dv-cell.lastfrozen').first()
	await expect(frozen).toBeVisible()
	expect(await frozen.evaluate((el) => getComputedStyle(el).borderInlineEndColor)).not.toBe('rgba(0, 0, 0, 0)')
	await chooseLayout(page, page.getByTestId('settings-panel'), 'List')
	await expect(page.getByTestId('list-item').first()).toBeVisible()
	await expect(page.getByTestId('settings-panel').getByRole('heading')).toHaveText('List settings')
})

test('filters read as sentences, match all or any, and group rules one level deep; sorts read their direction', async ({ page }) => {
	await openView(page, 'All features')
	await page.getByTestId('panel-filter').click()
	await page.getByTestId('filter-add').click()
	await page.getByTestId('filter-add-status').click()
	await expect(page.getByTestId('filter-field')).toHaveAccessibleName('Property: Status')
	await expect(page.getByTestId('filter-op')).toHaveText('is')
	await expect(page.getByTestId('filter-match')).toHaveCount(0)
	await page.getByTestId('filter-add-group').click()
	await page.getByTestId('group-add-status').click()
	await expect(page.getByTestId('filter-match')).toHaveAccessibleName('Match: all')
	await expect(page.getByTestId('group-match')).toHaveAccessibleName('Match: any')
	await page.getByTestId('filter-group').getByTestId('group-add').click()
	await page.getByTestId('group-rule-add-status').click()
	await expect(page.getByTestId('filter-group').getByTestId('filter-rule')).toHaveCount(2)
	await expect(page.getByTestId('panel-filter')).toContainText('3')
	await page.getByTestId('group-menu').click()
	await expect(page.getByTestId('group-make-rule')).toHaveCount(0)
	await page.getByTestId('group-remove').click()
	await expect(page.getByTestId('filter-group')).toHaveCount(0)
	// A rule turns into a group of its own, and a group of one turns back into the rule.
	await page.getByTestId('filter-rule-menu').first().click()
	await page.getByTestId('filter-make-group').click()
	await expect(page.getByTestId('filter-group').getByTestId('filter-rule')).toHaveCount(1)
	await expect(page.getByTestId('filter-rule')).toHaveCount(1)
	await page.getByTestId('group-menu').click()
	await page.getByTestId('group-make-rule').click()
	await expect(page.getByTestId('filter-group')).toHaveCount(0)
	await expect(page.getByTestId('filter-rule')).toHaveCount(1)
	await page.keyboard.press('Escape')
	await page.getByTestId('panel-sort').click()
	await page.getByTestId('sort-add').click()
	await page.getByTestId('sort-add-priority').click()
	await expect(page.getByTestId('sort-dir')).toHaveText(/ first$/)
})

test('Clear is an icon, and ⋯ copies the filters or sorts of another view', async ({ page }) => {
	await openView(page, 'All features')
	await page.getByTestId('panel-filter').click()
	await page.getByTestId('filter-add').click()
	await page.getByTestId('filter-add-status').click()
	await page.getByTestId('filter-add-group').click()
	await page.getByTestId('group-add-area').click()
	await page.keyboard.press('Escape')
	await page.getByTestId('panel-sort').click()
	await page.getByTestId('sort-add').click()
	await page.getByTestId('sort-add-priority').click()
	await page.keyboard.press('Escape')
	// A new view starts with none, and copies them from All features.
	await page.getByTestId('view-add').click()
	await page.getByRole('menuitem', { name: 'Gallery' }).click()
	await page.getByTestId('panel-filter').click()
	await expect(page.getByTestId('filters-clear')).toHaveCount(0)
	await page.getByTestId('filters-menu').click()
	await page.getByTestId('filters-copy').click()
	await page.getByRole('menuitem', { name: /All features/ }).click()
	await expect(page.getByTestId('filter-rule')).toHaveCount(2)
	await expect(page.getByTestId('filter-group')).toHaveCount(1)
	await page.getByTestId('filters-clear').click()
	await expect(page.getByTestId('filter-rule')).toHaveCount(0)
	await page.keyboard.press('Escape')
	await page.getByTestId('panel-sort').click()
	await page.getByTestId('sorts-menu').click()
	await page.getByTestId('sorts-copy').click()
	await page.getByRole('menuitem', { name: /All features/ }).click()
	await expect(page.getByTestId('sort-rule')).toHaveCount(1)
	// The copy is its own: All features keeps its filters after this view's are cleared.
	await page.keyboard.press('Escape')
	await page.getByRole('radio', { name: 'All features' }).click()
	await expect(page.getByTestId('panel-filter')).toContainText('2')
})

test('groups order by count, from one picker of sort orders', async ({ page }) => {
	await openView(page, 'All features')
	await settingsPage(page, 'group')
	await page.getByTestId('group-field').click()
	await page.getByTestId('group-by-area').click()
	// One picker of sort orders, like Group by's: no summary maths.
	await page.getByTestId('group-order-by').click()
	await expect(page.getByRole('listbox', { name: 'Order groups by' }).getByRole('option')).toHaveText(['Option order', 'A → Z', 'Z → A', 'Manual', 'Count, Low → High', 'Count, High → Low'])
	await page.getByTestId('group-order-count-asc').click()
	await expect(page.getByTestId('group-order-by')).toContainText('Count, Low → High')
	await page.keyboard.press('Escape')
	const sizes = () => page.locator('.dv-row[data-group]').evaluateAll((els) => {
		const n = new Map<string, number>()
		for (const e of els) n.set(e.getAttribute('data-group')!, (n.get(e.getAttribute('data-group')!) ?? 0) + 1)
		return [...n.values()]
	})
	const counts = await sizes()
	expect(counts.length).toBeGreaterThan(2)
	expect(counts).toEqual([...counts].sort((a, b) => a - b))
})

test('Manual lets you drag the groups into order', async ({ page }) => {
	await openView(page, 'All features')
	await settingsPage(page, 'group')
	await page.getByTestId('group-field').click()
	await page.getByTestId('group-by-area').click()
	await page.getByTestId('group-order-by').click()
	await page.getByTestId('group-order-manual').click()
	await expect(page.getByRole('listbox', { name: 'Order groups by' })).toBeHidden()
	const list = page.getByTestId('group-order-list').locator('[data-group-row]')
	const before = await list.evaluateAll((els) => els.map((e) => e.getAttribute('data-group-row')!))
	const from = (await page.getByTestId(`group-grip-${before.at(-1)}`).boundingBox())!
	const to = (await list.first().boundingBox())!
	await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
	await page.mouse.down()
	await page.mouse.move(to.x + 20, to.y + 4, { steps: 8 })
	await page.mouse.up()
	const want = [before.at(-1)!, ...before.slice(0, -1)]
	await expect.poll(() => list.evaluateAll((els) => els.map((e) => e.getAttribute('data-group-row')!))).toEqual(want)
	// The table follows: its groups (those with rows) come in the same order.
	const shown = () => page.locator('.dv-row[data-group]').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('data-group')!))])
	await expect.poll(async () => { const s = await shown(); return want.filter((k) => s.includes(k)) }).toEqual(await shown())
})

// Rule 58: every settings page keeps the first page's edges, so nothing shifts on switching pages.
for (const width of [1280, 349]) {
	test(`every page of Customize view keeps the first page’s edges (${width}px)`, async ({ page }) => {
		await openView(page, 'All features')
		await page.setViewportSize({ width, height: 800 })
		// A rule, a sort and a group, so Filter, Sort and Group draw their cards and lists.
		await settingsPage(page, 'filter')
		const panel = page.getByTestId('settings-panel')
		await panel.getByTestId('filter-add').click()
		await page.getByTestId('filter-add-status').click()
		await page.keyboard.press('Escape')
		await expect(panel.getByTestId('filter-rule')).toHaveCount(1)
		await panel.getByTestId('settings-back').click()
		await panel.getByTestId('settings-sort').click()
		await panel.getByTestId('sort-add').click()
		await page.getByTestId('sort-add-priority').click()
		await panel.getByTestId('settings-back').click()
		await panel.getByTestId('settings-group').click()
		await panel.getByTestId('group-field').click()
		await page.getByTestId('group-by-area').click()
		await panel.getByTestId('settings-back').click()
		expect(await panel.evaluate((el) => !!el.closest('[data-stacked]'))).toBe(width < 400)
		const head = panel.locator('.dv-settings-head')
		const problems: string[] = []
		let first: { left: number; right: number } | null = null
		for (const id of ['root', 'layout', 'fields', 'filter', 'sort', 'group']) {
			if (id !== 'root') await panel.getByTestId(`settings-${id}`).click()
			await expect(panel.getByTestId('settings-back')).toHaveCount(id === 'root' ? 0 : 1)
			await page.mouse.move(0, 0)
			await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
			// The first page's rows set the edges; its name row is measured against them below.
			const bars = panel.locator(`.dv-settings-head, ${id === 'root' ? '.dv-settings-rows' : '.dv-settings-body > *'}`)
			const n = await bars.count()
			const { bad, seen, found } = await barEdges(page, { bars, ends: [false, ...Array(n - 1).fill(true)], boxed: '.dvp-card, .dvp-group' })
			if (bad.length) problems.push(`${id}: ${bad.join('; ')} (${seen.join(', ')})`)
			const box = (await panel.boundingBox())!
			const own = found.slice(1).filter((f) => f.left !== null)
			const edges = { left: Math.min(...own.map((f) => f.left!)) - box.x, right: box.x + box.width - Math.max(...own.map((f) => f.right!)) }
			first ??= edges
			if (id === 'root') {
				// The name's row: the icon's box starts where the rows' icons do, the field ends where their chevrons do.
				const name = (await panel.locator('.dv-settings-name > :first-child').boundingBox())!
				const field = (await panel.locator('.dv-settings-name > :last-child').boundingBox())!
				const row = { left: name.x - box.x, right: box.x + box.width - (field.x + field.width) }
				if (Math.abs(row.left - edges.left) > 1 || Math.abs(row.right - edges.right) > 1) problems.push(`root: the name's row ${row.left.toFixed(1)} … ${row.right.toFixed(1)} from the sides, the rows' ${edges.left.toFixed(1)} … ${edges.right.toFixed(1)}`)
			}
			if (Math.abs(edges.left - first.left) > 1 || Math.abs(edges.right - first.right) > 1) problems.push(`${id}: text ${edges.left.toFixed(1)} … ${edges.right.toFixed(1)} from the sides, the first page's ${first.left.toFixed(1)} … ${first.right.toFixed(1)}`)
			// Close ends on the toolbar's end.
			const ends = await barEdges(page, { bars: page.locator('[data-testid="toolbar"], [data-testid="settings-panel"] .dv-settings-head').filter({ visible: true }), starts: [false, false] })
			if (ends.bad.length) problems.push(`${id}: ${ends.bad.join('; ')} (${ends.seen.join(', ')})`)
			if (id !== 'root') await panel.getByTestId('settings-back').click()
		}
		expect(problems, problems.join('\n')).toEqual([])
	})
}

markKnown()
