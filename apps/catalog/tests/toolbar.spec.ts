import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'
import { settingsPage } from './views-helpers'

/** The toolbar's parts in order, and whether any is cut off or sits over its neighbour. */
async function fit(page: Page) {
	return page.getByTestId('toolbar').evaluate((bar) => {
		const parts = [...bar.querySelectorAll<HTMLElement>(':scope > :not(input), .dv-view-tabs > *, .dv-fold > *, .dv-tools > *, .dv-end > *')].filter((el) => !el.matches('.dv-view-tabs, .dv-fold, .dv-tools, .dv-end') && getComputedStyle(el).visibility !== 'hidden' && el.offsetParent !== null)
		const box = bar.getBoundingClientRect()
		const rects = parts.map((el) => el.getBoundingClientRect()).sort((a, b) => a.left - b.left)
		let overlap = 0
		for (let i = 1; i < rects.length; i++) overlap = Math.max(overlap, rects[i - 1].right - rects[i].left)
		return { width: Math.round(box.width), height: Math.round(box.height), spill: Math.round(Math.max(0, ...rects.map((r) => r.right - box.right))), overlap: Math.round(overlap), slack: Math.round(box.right - Math.max(...rects.map((r) => r.right))) }
	})
}

// Rule 58: at every width its pane allows, the bar is one line, nothing is cut off and nothing overlaps.
test('the view toolbar steps down as it narrows and never clips or overlaps', async ({ page }) => {
	await page.goto('/#/views')
	// The fullest bar: a gallery (it has a Cards button) with a filter, a sort, a group and hidden rows.
	await page.evaluate(() => {
		const views = JSON.parse(localStorage.getItem('parasol-catalog:views') ?? '[]')
		localStorage.removeItem('parasol-catalog:views')
		void views
	})
	await page.reload()
	await page.locator('.parasol-desktop').getByText('Pictures', { exact: true }).first().click()
	await page.evaluate(() => {
		const all = JSON.parse(localStorage.getItem('parasol-catalog:views')!)
		const v = all.find((x: { kind: string }) => x.kind === 'gallery')
		v.sorts = [{ field: 'priority', dir: 'asc' }]
		v.filters = [{ id: 'f', field: 'status', op: 'is', value: 'done' }]
		v.group = { field: 'area', collapsed: [] }
		v.hiddenRows = ['f1', 'f2']
		v.fields.find((p: { id: string }) => p.id === 'notes').hidden = true
		localStorage.setItem('parasol-catalog:views', JSON.stringify(all))
	})
	await page.reload()
	await page.locator('.parasol-desktop').getByText('Pictures', { exact: true }).first().click()
	const host = page.getByTestId('view-host')
	const seen: string[] = []
	const bad: string[] = []
	for (const w of [...Array.from({ length: 46 }, (_, i) => 1220 - i * 20), 500, 700, 1000, 1220]) {
		await host.evaluate((el, width) => ((el as HTMLElement).style.cssText = `flex: none; width: ${width}px`), w)
		// The bar refits when the browser reports its new size, before the next paint.
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
		const f = await fit(page)
		seen.push(`${f.width}/${await page.getByTestId('toolbar').getAttribute('data-step')}:${f.slack}${f.overlap > 0 ? '!' + f.overlap : ''}`)
		if (f.spill > 0 || f.overlap > 0 || f.height >= 60) bad.push(`${w}px spill ${f.spill} overlap ${f.overlap} height ${f.height}`)
	}
	expect(bad, seen.join(' ')).toEqual([])
	// Widened again, it is back to its fullest form.
	await expect(page.getByTestId('toolbar')).toHaveAttribute('data-step', '0')
	// Properties, Filter and Sort are icon-only at every width; the name is the label.
	await expect(page.getByTestId('panel-filter')).toHaveAccessibleName('Filter')
	// The label is there only for the name (visually hidden), never drawn.
	await expect(page.getByTestId('panel-filter').locator('span:not(.sr-only)', { hasText: 'Filter' })).toHaveCount(0)
	// The smallest form still reaches everything: the layout menu, the panels, search, the hidden rows' menu and the app's ⋯ items.
	await host.evaluate((el) => ((el as HTMLElement).style.cssText = 'flex: none; width: 380px'))
	await expect(page.getByTestId('toolbar')).toHaveAttribute('data-step', '4')
	await page.getByTestId('view-settings').click()
	await page.getByRole('menuitem', { name: /Filter/ }).click()
	await expect(page.getByTestId('panel-filter-content')).toBeVisible()
	await page.keyboard.press('Escape')
	await page.getByTestId('view-settings').click()
	await expect(page.getByRole('menuitem', { name: 'Unhide all 2 rows' })).toBeVisible()
	await page.keyboard.press('Escape')
	await page.getByTestId('view-more').click()
	await expect(page.getByRole('menuitem', { name: 'Export as CSV' })).toBeVisible()
	await expect(page.getByRole('menuitem', { name: /Undo/ })).toHaveCount(0)
	await page.keyboard.press('Escape')
	await page.getByTestId('search-button').click()
	const before = await page.getByTestId('card').count()
	await page.getByRole('searchbox', { name: 'Search this view' }).fill('fill handle')
	await expect.poll(() => page.getByTestId('card').count()).toBeLessThan(before)
	await page.keyboard.press('Escape')
	// The folded search's popup is still open: the first click away only closes it (rule 89).
	if (await page.getByRole('searchbox', { name: 'Search this view' }).isVisible()) await page.keyboard.press('Escape')
	// Folded, the views' tabs are one button (rule 100): its menu, under it, has every view, then the view's own items.
	const views = page.getByTestId('toolbar').locator('[data-collapsed]')
	await expect(views).toHaveCount(1)
	await views.click()
	await expect(page.getByTestId('view-rename')).toBeInViewport()
	const pick = page.getByRole('menuitemradio', { name: 'Feature list' })
	// Widened while it's open, the bar waits: the row keeps the focus.
	await pick.hover()
	await host.evaluate((el) => ((el as HTMLElement).style.cssText = 'flex: none; width: 1220px'))
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
	await expect(pick).toBeFocused()
	await pick.click()
	await expect(page.getByTestId('list')).toBeVisible()
	await expect(page.getByTestId('toolbar')).toHaveAttribute('data-step', '0')
	await expect(page.getByRole('tab', { name: 'Feature list' })).toBeFocused()
})

/** A fresh view page: no saved views, the sample data. */
async function fresh(page: Page) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await expect(page.getByTestId('table')).toBeVisible()
}

// The panels' pickers are the kit Combobox: a chevron when closed, arrows + Enter pick, typing filters, Esc closes.
test('Filter and Group pick a property from the keyboard', async ({ page }) => {
	await fresh(page)
	await page.getByTestId('panel-filter').click()
	await page.getByTestId('filter-add').click()
	const list = page.getByRole('listbox', { name: 'Properties' })
	await expect(list).toBeVisible()
	await expect(page.getByRole('combobox', { name: 'Properties' })).toBeFocused()
	const second = await list.getByRole('option').nth(1).innerText()
	await page.keyboard.press('ArrowDown')
	await page.keyboard.press('Enter')
	await expect(list).toBeHidden()
	await expect(page.getByTestId('filter-field')).toHaveAccessibleName(`Property: ${second.trim()}`)
	// The rule's property picker: type to filter, Enter picks the first match.
	await page.getByTestId('filter-field').click()
	await page.keyboard.type('stat')
	await expect(list.getByRole('option')).toHaveCount(1)
	await page.keyboard.press('Enter')
	await expect(page.getByTestId('filter-field')).toHaveAccessibleName('Property: Status')
	await expect(page.getByTestId('filter-choice')).toBeVisible()
	await page.keyboard.press('Escape')

	await settingsPage(page, 'group')
	const group = page.getByTestId('group-field')
	await expect(group).toHaveAccessibleName('Group by: None')
	await expect(group.locator('svg').last()).toBeVisible()
	await group.click()
	await page.keyboard.type('area')
	await page.keyboard.press('Enter')
	await expect(group).toHaveAccessibleName('Group by: Area')
	await expect(page.getByTestId('group-row').first()).toBeVisible()
	// Escape with text clears the search; on an empty one it closes the list and leaves the panel open.
	await group.click()
	await page.keyboard.type('zz')
	await expect(page.getByRole('listbox', { name: 'Group by' }).getByRole('option')).toHaveCount(0)
	await page.keyboard.press('Escape')
	await expect(page.getByRole('listbox', { name: 'Group by' }).getByRole('option').first()).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(page.getByRole('listbox', { name: 'Group by' })).toBeHidden()
	await expect(page.getByTestId('group-panel')).toBeVisible()
})

// Typing the first letter puts a count on the Search button, which makes the bar measure its forms again.
// Opening search widens the bar, so it may take a smaller form; that must never tear down the open field, or focus falls to the page.
test('typing in the search keeps focus in its field at every width', async ({ page }) => {
	await fresh(page)
	const host = page.getByTestId('view-host')
	const lost: string[] = []
	let tried = 0
	for (let w = 900; w > 380; w -= 30) {
		await host.evaluate((el, width) => ((el as HTMLElement).style.cssText = `flex: none; width: ${width}px`), w)
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
		tried++
		await page.getByTestId('search-button').click()
		const field = page.getByRole('searchbox', { name: 'Search this view' })
		await expect(field).toBeFocused()
		// Counts the times the open search is torn down (a larger form tried for a moment).
		await field.evaluate((el) => {
			const w = window as unknown as { torn: number }
			w.torn = 0
			new MutationObserver((records) => records.forEach((r) => r.removedNodes.forEach((n) => (n === el || n.contains(el)) && w.torn++))).observe(document.body, { childList: true, subtree: true })
		})
		await page.keyboard.type('m')
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
		const torn = await page.evaluate(() => (window as unknown as { torn: number }).torn)
		if (torn || !(await field.evaluate((el) => el === document.activeElement).catch(() => false))) lost.push(`${w}px${torn ? ' torn down' : ''}`)
		// Empty and closed again, the bar is free to take a larger form.
		await page.evaluate(() => {
			const f = document.querySelector<HTMLInputElement>('input[aria-label="Search this view"]')
			if (f) (f.focus(), (f.value = ''), f.dispatchEvent(new Event('input', { bubbles: true })))
		})
		await page.keyboard.press('Escape')
		await expect(page.getByRole('searchbox', { name: 'Search this view' })).toHaveCount(0)
	}
	expect(tried).toBeGreaterThan(0)
	expect(lost).toEqual([])
})

// A bar that mounts narrower than its full form takes the form that fits at once, never overflowing
// (measuring it again while it was still being measured used to leave it in a form too wide).
for (const width of [560, 700, 820]) {
	test(`a toolbar that mounts narrow fits from its first frame (${width}px window)`, async ({ page }) => {
		await page.setViewportSize({ width, height: 700 })
		await page.addInitScript(() => {
			const w = window as unknown as { overflowed: string[] }
			w.overflowed = []
			const tick = () => {
				const bar = document.querySelector<HTMLElement>('[data-testid=toolbar]')
				if (bar && bar.clientWidth && bar.scrollWidth > bar.clientWidth + 1) w.overflowed.push(`${bar.dataset.step} ${bar.clientWidth}/${bar.scrollWidth}`)
				requestAnimationFrame(tick)
			}
			requestAnimationFrame(tick)
		})
		await page.goto('/#/views')
		await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
		await page.reload()
		await expect(page.getByTestId('toolbar')).toBeVisible()
		await page.waitForTimeout(300)
		expect(await page.evaluate(() => (window as unknown as { overflowed: string[] }).overflowed)).toEqual([])
	})
}

markKnown()
