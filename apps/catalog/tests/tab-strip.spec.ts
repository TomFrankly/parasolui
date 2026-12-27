import { expect, test } from '@playwright/test'

// The kit's tab rows (@parasolui/ui/tab-strip) on their catalog pages: the ARIA tab pattern, keys,
// "N more" keeping the chosen tab shown, and DocTabs' close, move and pin.

test('PaneTabs: one Tab stop, arrows pick and wrap, the panel is labeled by its tab', async ({ page }) => {
	await page.goto('/#/solo/part:panetabs')
	const row = page.getByTestId('ex-pane-fill')
	const details = row.getByRole('tab', { name: 'Details' })
	await expect(details).toHaveAttribute('aria-selected', 'true')
	await expect(details).toHaveAttribute('tabindex', '0')
	await details.focus()
	await expect(row.getByTestId('pane-tabs-more')).toBeVisible()
	await page.keyboard.press('ArrowLeft')
	// Wraps to the last tab in the row; the folded ones stay in "N more" (rule 105).
	const last = row.getByRole('tab').last()
	await expect(last).toBeFocused()
	await expect(last).toHaveAttribute('aria-selected', 'true')
	const name = (await last.textContent())!.trim()
	const panel = page.getByRole('tabpanel', { name }).first()
	await expect(panel).toBeVisible()
	await expect(last).toHaveAttribute('aria-controls', (await panel.getAttribute('id'))!)
	await page.keyboard.press('Home')
	await expect(details).toBeFocused()
})

test('PaneTabs: folded tabs are in "N more", and picking one shows it in the row', async ({ page }) => {
	await page.goto('/#/solo/part:panetabs')
	const row = page.getByTestId('ex-pane-fill')
	const more = row.getByTestId('pane-tabs-more')
	await expect(more).toHaveText(/\d more/)
	await more.click()
	await page.getByTestId('pane-tabs-more-history').click()
	await expect(row.getByRole('tab', { name: 'History' })).toHaveAttribute('aria-selected', 'true')
	await expect(row.getByRole('tab', { name: 'History' })).toBeVisible()
	// The row never wraps (rule 82): every tab sits on one line.
	const tops = await row.getByRole('tab').evaluateAll((els) => [...new Set(els.filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().top)))])
	expect(tops).toHaveLength(1)
})

test('PaneTabs: underline and scroll looks', async ({ page }) => {
	await page.goto('/#/solo/part:panetabs')
	await expect(page.getByTestId('ex-pane-line')).toHaveAttribute('data-look', 'underline')
	const scroll = page.getByTestId('ex-pane-scroll')
	await expect(scroll.getByTestId('pane-tabs-more')).toHaveCount(0)
	await scroll.getByRole('tab', { name: 'Details' }).focus()
	await page.keyboard.press('End')
	await expect(scroll.getByRole('tab', { name: 'Notes' })).toBeInViewport()
})

test('DocTabs: arrows move focus only, Enter opens, Delete closes and opens the neighbor', async ({ page }) => {
	await page.goto('/#/solo/part:doctabs')
	const row = page.getByTestId('ex-doc-fill')
	const plan = row.getByRole('tab', { name: 'Launch plan' })
	await expect(plan).toHaveAttribute('aria-selected', 'true')
	await plan.focus()
	await page.keyboard.press('ArrowRight')
	const notes = row.getByRole('tab', { name: 'Meeting notes' })
	await expect(notes).toBeFocused()
	await expect(plan).toHaveAttribute('aria-selected', 'true')
	await page.keyboard.press('Enter')
	await expect(notes).toHaveAttribute('aria-selected', 'true')
	await expect(notes).toHaveAccessibleDescription('Edited')
	await page.keyboard.press('Delete')
	await expect(row.getByRole('tab')).toHaveCount(3)
	await expect(row.getByRole('tab', { name: 'Reading list' })).toHaveAttribute('aria-selected', 'true')
})

test('DocTabs: pinned tabs stay first, ⌥⇧→ moves within the group, the menu pins', async ({ page }) => {
	await page.goto('/#/solo/part:doctabs')
	const row = page.getByTestId('ex-doc-fill')
	const names = () => row.getByRole('tab').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? e.textContent!.trim()))
	await expect.poll(names).toEqual(['Inbox', 'Launch plan', 'Meeting notes', 'Reading list'])
	await row.getByRole('tab', { name: 'Launch plan' }).focus()
	await page.keyboard.press('Alt+Shift+ArrowLeft')
	// Can't move in front of a pinned tab.
	await expect.poll(names).toEqual(['Inbox', 'Launch plan', 'Meeting notes', 'Reading list'])
	await page.keyboard.press('Alt+Shift+ArrowRight')
	await expect.poll(names).toEqual(['Inbox', 'Meeting notes', 'Launch plan', 'Reading list'])
	await row.getByRole('tab', { name: 'Reading list' }).click({ button: 'right' })
	await page.getByRole('menuitem', { name: 'Pin' }).click()
	await expect.poll(names).toEqual(['Inbox', 'Reading list', 'Meeting notes', 'Launch plan'])
	// Pinned tabs are icon only, named by aria-label.
	await expect(row.getByRole('tab', { name: 'Reading list' })).toHaveText('')
})

test('DocTabs: + adds a tab and opens it; Joined draws the open tab on the page surface', async ({ page }) => {
	await page.goto('/#/solo/part:doctabs')
	const row = page.getByTestId('ex-doc-joined')
	await expect(row).toHaveAttribute('data-variant', 'joined')
	await row.getByTestId('doc-tabs-add').click()
	await expect(row.getByRole('tab', { name: 'Untitled' })).toHaveAttribute('aria-selected', 'true')
	const open = row.locator('.parasol-dtab[data-state="on"]')
	const bg = await open.evaluate((el) => getComputedStyle(el).backgroundColor)
	const bar = await row.evaluate((el) => getComputedStyle(el).backgroundColor)
	expect(bg).not.toBe(bar)
})

// The chosen fill (the sliding pill) follows a click: it watches data-state, so the tabs carry it.
for (const [page_, row, tab] of [
	['part:doctabs', 'ex-doc-fill', 'Reading list'],
	['part:panetabs', 'ex-pane-scroll', 'Prompt'],
] as const) {
	test(`${row}: the chosen fill moves to a clicked tab`, async ({ page }) => {
		await page.goto(`/#/solo/${page_}`)
		const strip = page.getByTestId(row)
		await strip.getByRole('tab', { name: tab }).click()
		const left = async () => {
			const pill = await strip.locator('[data-sliding-layer]').boundingBox()
			const on = await strip.locator('[data-state="on"]').boundingBox()
			return pill && on ? Math.abs(Math.round(pill.x - on.x)) : null
		}
		await expect.poll(left).toBe(0)
	})
}

test('DocTabs Joined: + sits level with the tabs, and the bar is the sidebar surface', async ({ page }) => {
	await page.goto('/#/solo/part:doctabs')
	const row = page.getByTestId('ex-doc-joined')
	const tab = (await row.getByRole('tab').last().boundingBox())!
	const add = (await row.getByTestId('doc-tabs-add').boundingBox())!
	expect(Math.abs(tab.y + tab.height / 2 - (add.y + add.height / 2))).toBeLessThan(3)
	const [bar, sidebar] = await row.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).getPropertyValue('--sidebar')])
	expect(sidebar).toBeTruthy()
	expect(bar).not.toBe('rgba(0, 0, 0, 0)')
})

test('DocGroups: a note open in two groups updates in both; the menu and ⌘\\ split; a group closes with its last tab', async ({ page }) => {
	await page.goto('/#/solo/part:docgroups')
	const groups = page.getByTestId('ex-groups').locator('[data-dgroup]')
	await expect(groups).toHaveCount(2)
	await groups.nth(0).getByRole('textbox').fill('Ship it on Monday.')
	await expect(groups.nth(1).getByRole('textbox')).toHaveValue('Ship it on Monday.')
	// The other group is quiet; clicking into it makes it the active one.
	await expect(groups.nth(1).getByTestId('ex-groups-tabs')).toHaveAttribute('data-quiet')
	await groups.nth(1).getByRole('textbox').click()
	await expect(groups.nth(0).getByTestId('ex-groups-tabs')).toHaveAttribute('data-quiet')

	await groups.nth(0).getByRole('tab', { name: 'Meeting notes' }).click({ button: 'right' })
	await page.getByRole('menuitem', { name: 'Split down' }).click()
	await expect(groups).toHaveCount(3)
	await expect(groups.nth(1).getByRole('tab')).toHaveText(['Meeting notes'])

	await groups.nth(1).getByRole('tab').focus()
	await page.keyboard.press('Delete')
	await expect(groups).toHaveCount(2)
	await groups.nth(0).getByRole('tab', { name: 'Launch plan' }).focus()
	await page.keyboard.press('ControlOrMeta+\\')
	await expect(groups).toHaveCount(3)
	await expect(groups.nth(1).getByRole('tab', { name: 'Launch plan' })).toHaveAttribute('aria-selected', 'true')
})

test('DocGroups: dividers take arrow keys and stay above each group’s minimum', async ({ page }) => {
	await page.goto('/#/solo/part:docgroups')
	const divider = page.getByTestId('ex-groups').getByRole('separator')
	const first = page.getByTestId('ex-groups').locator('[data-dgroup]').first()
	const before = (await first.boundingBox())!.width
	await divider.focus()
	await page.keyboard.press('ArrowLeft')
	await expect.poll(async () => (await first.boundingBox())!.width).toBeLessThan(before)
	await page.keyboard.press('Home')
	await expect.poll(async () => Math.round((await first.boundingBox())!.width)).toBeGreaterThanOrEqual(119)
})

test('DocTabs: names start at the left, and a short name keeps the even width', async ({ page }) => {
	await page.goto('/#/solo/part:doctabs')
	const row = page.getByTestId('ex-doc-fill')
	await row.getByTestId('doc-tabs-add').click()
	const tabs = row.locator('.parasol-dtab:not(.pinned)')
	const widths = await tabs.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)))
	expect(new Set(widths).size).toBe(1)
	for (const tab of await tabs.all()) {
		const gap = await tab.evaluate((el) => {
			const icon = el.querySelector('.parasol-dtab-icon')!.getBoundingClientRect()
			const range = document.createRange()
			range.selectNodeContents(el.querySelector('.parasol-dtab-label')!)
			return range.getBoundingClientRect().left - icon.right
		})
		expect(gap).toBeLessThan(10)
	}
})

test("DocGroups: a dragged tab offers no drop that would leave it where it is, and no top edge until groups stack", async ({ page }) => {
	await page.goto('/#/solo/part:docgroups')
	const groups = page.getByTestId('ex-groups').locator('[data-dgroup]')
	await expect(groups).toHaveCount(2)
	const zone = (i: number) => groups.nth(i).locator('.parasol-dgroup-stage').first().getAttribute('data-zone')
	const tab = (await groups.nth(0).getByRole('tab').first().boundingBox())!
	const own = (await groups.nth(0).locator('.parasol-dgroup-stage').first().boundingBox())!
	const other = (await groups.nth(1).locator('.parasol-dgroup-stage').first().boundingBox())!
	const to = (x: number, y: number) => page.mouse.move(x, y, { steps: 6 })
	await page.mouse.move(tab.x + tab.width / 2, tab.y + tab.height / 2)
	await page.mouse.down()
	await to(tab.x + tab.width / 2, tab.y + 90) // pulled down off its row
	// Its own group: the middle drops nowhere; the bottom edge splits it from the group's other tab.
	await to(own.x + own.width / 2, own.y + own.height / 2)
	await expect.poll(() => zone(0)).toBeNull()
	await to(own.x + own.width / 2, own.y + own.height - 6)
	await expect.poll(() => zone(0)).toBe('down')
	// Another group's middle takes it, and its top edge waits for a stacked split.
	await to(other.x + other.width / 2, other.y + other.height / 2)
	await expect.poll(() => zone(1)).toBe('center')
	await to(other.x + other.width / 2, other.y + 6)
	await expect.poll(() => zone(1)).toBe('center')
	await page.keyboard.press('Escape')
	await page.mouse.up()
	await expect(groups).toHaveCount(2)
})

test('DocGroups: a tab pulled down under its own bar offers no split until it crosses the lift strip, and frames let the drag pass', async ({ page }) => {
	await page.goto('/#/solo/part:docgroups')
	const groups = page.getByTestId('ex-groups').locator('[data-dgroup]')
	await expect(groups).toHaveCount(2)
	const zone = () => groups.nth(0).locator('.parasol-dgroup-stage').first().getAttribute('data-zone')
	const dragging = () => page.evaluate(() => document.documentElement.hasAttribute('data-parasol-tab-drag'))
	const tab = (await groups.nth(0).getByRole('tab').first().boundingBox())!
	const own = (await groups.nth(0).locator('.parasol-dgroup-stage').first().boundingBox())!
	const to = (x: number, y: number) => page.mouse.move(x, y, { steps: 6 })
	await page.mouse.move(tab.x + tab.width / 2, tab.y + tab.height / 2)
	await page.mouse.down()
	// Just under the bar, by the left edge: nothing lights yet.
	await to(own.x + 8, own.y + 40)
	expect(await dragging()).toBe(true)
	await expect.poll(zone).toBeNull()
	// Past the strip, the left edge splits.
	await to(own.x + 8, own.y + Math.max(120, own.height / 2))
	await expect.poll(zone).toBe('left')
	await page.keyboard.press('Escape')
	await page.mouse.up()
	expect(await dragging()).toBe(false)
	await expect(groups).toHaveCount(2)
})
