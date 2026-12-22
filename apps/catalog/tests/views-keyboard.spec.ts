// The data views from the keyboard, Notion's model (Parasol UI rule 32): the first ↓ selects the
// first row, ⌘↵ opens and ↵ never does (in a table it edits a value you can type into), Delete or ⌫
// deletes the selected rows with an Undo toast (rule 97; on table values it clears them), ⌘/ opens
// the row's menu with focus in it, Esc closes the page and keeps your place, going to a view from
// the sidebar puts focus in it, and a key pressed while focus is nowhere goes to the first view in
// reading order (a source that can't add rows, as the ViewHost example's Journal, too).
import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'
import { STARTER } from './views-helpers'

async function fresh(page: Page) {
	await page.goto('/#/views')
	await page.evaluate(() => {
		localStorage.removeItem('parasol-catalog:views')
		localStorage.removeItem('parasol:dock:dv-item')
	})
	await page.reload()
	await expect(page.getByTestId('table')).toBeVisible()
}
/** Goes to a view by its sidebar row, as a person does. */
const goTo = (page: Page, name: string) => page.locator('.parasol-desktop').getByText(name, { exact: true }).first().click()

const cell = (page: Page, row: string, field: string) => page.locator(`[data-cell][data-row="${row}"][data-field="${field}"]`)
const tableRow = (page: Page, row: string) => page.locator(`[data-testid="table"] [data-row-id="${row}"]`)
const pane = (page: Page) => page.getByTestId('item-page')
const title = (page: Page) => page.getByTestId('page-title')
/** The selected item's id in a list, gallery or board. */
const picked = (page: Page) => page.locator('[data-row-id][aria-selected="true"]').getAttribute('data-row-id')
/** The delete toast, by what it says went. */
const toast = (page: Page, text: string | RegExp) => page.locator('[data-parasol-toast-item]', { has: page.locator('[data-toast-title]', { hasText: text }) })
const undoIn = (page: Page, text: string | RegExp) => toast(page, text).locator('[data-toast-action]', { hasText: 'Undo' })
const featureOf = async (page: Page, row: string) => (await cell(page, row, 'feature').innerText()).replace(/\s*Open$/, '').trim()

test.describe('the table', () => {
	test('↵ never opens: on a value it can’t type into it does nothing, on one it can it edits; ⌘↵ opens', async ({ page }) => {
		await fresh(page)
		// Picture is read-only and calculated: a click selects it, ↵ leaves it be, ⌘↵ opens its row.
		await cell(page, 'f2', 'picture').click()
		await expect(cell(page, 'f2', 'picture')).toHaveClass(/\bfocus\b/)
		await page.keyboard.press('Enter')
		await expect(pane(page)).not.toBeInViewport()
		await expect(cell(page, 'f2', 'picture')).toHaveClass(/\bfocus\b/)
		await page.keyboard.press('ControlOrMeta+Enter')
		await expect(pane(page)).toBeInViewport()
		await expect(title(page)).toHaveValue(await featureOf(page, 'f2'))

		// Esc (focus is in the table) closes it and keeps the value selected: ↓ goes on to the next row.
		await page.keyboard.press('Escape')
		await expect(pane(page)).not.toBeInViewport()
		await expect(page.getByTestId('table')).toBeFocused()
		await expect(cell(page, 'f2', 'picture')).toHaveClass(/\bfocus\b/)
		await page.keyboard.press('ArrowDown')
		await expect(cell(page, 'f3', 'picture')).toHaveClass(/\bfocus\b/)

		// A checkbox: ↵ doesn't open it either.
		await page.keyboard.press('Escape')
		await cell(page, 'f3', 'tested').click()
		await page.keyboard.press('Enter')
		await expect(pane(page)).not.toBeInViewport()

		// Notes is text you can type into: ↵ edits it, and ⌘↵ opens the row.
		await page.keyboard.press('Escape')
		await cell(page, 'f4', 'notes').click()
		await page.keyboard.press('Escape')
		await expect(cell(page, 'f4', 'notes')).not.toHaveClass(/\bediting\b/)
		await page.keyboard.press('Enter')
		await expect(cell(page, 'f4', 'notes')).toHaveClass(/\bediting\b/)
		await page.keyboard.press('Escape')
		await expect(cell(page, 'f4', 'notes')).not.toHaveClass(/\bediting\b/)
		await expect(pane(page)).not.toBeInViewport()
		await page.keyboard.press('ControlOrMeta+Enter')
		await expect(pane(page)).toBeInViewport()
	})

	test('with nothing selected the first ↓ selects the first row', async ({ page }) => {
		await fresh(page)
		await page.getByTestId('table').focus()
		await page.keyboard.press('ArrowDown')
		await expect(page.locator('[data-cell].focus')).toHaveAttribute('data-row', 'f1')
	})

	test('⌘↵ opens the one row ticked in the gutter; ↵ doesn’t', async ({ page }) => {
		await fresh(page)
		await tableRow(page, 'f5').getByTestId('row-pick').click()
		await page.keyboard.press('Enter')
		await expect(pane(page)).not.toBeInViewport()
		await page.keyboard.press('ControlOrMeta+Enter')
		await expect(pane(page)).toBeInViewport()
		// Beside its side peek the table shows as a list (ViewConfig.sidePeek).
		await expect(page.getByTestId('list-item').and(page.locator('.opened'))).toHaveAttribute('data-row-id', 'f5')
	})

	test('after the Open button’s page closes, ↓ goes on from its row', async ({ page }) => {
		await fresh(page)
		const name = cell(page, 'f3', 'feature')
		await name.hover()
		await name.getByTestId('open-row').click()
		await expect(pane(page)).toBeInViewport()
		await page.keyboard.press('Escape')
		await expect(pane(page)).not.toBeInViewport()
		await page.keyboard.press('ArrowDown')
		await expect(page.locator('[data-cell].focus')).toHaveAttribute('data-row', 'f4')
	})

	test('Delete on a selected value clears it, an edit that says so in a toast with Undo, not a delete; ⌘Z brings it back', async ({ page }) => {
		await fresh(page)
		const notes = cell(page, 'f2', 'notes')
		const was = (await notes.innerText()).trim()
		expect(was).not.toBe('')
		await notes.click()
		await page.keyboard.press('Escape')
		await page.keyboard.press('Delete')
		await expect(notes).toHaveText('')
		await expect(tableRow(page, 'f2')).toHaveCount(1)
		await expect(undoIn(page, 'Cleared a value')).toBeVisible()
		await page.keyboard.press('ControlOrMeta+z')
		await expect(notes).toHaveText(was)
		// The undo says so in the same place, with Redo.
		await expect(page.locator('[data-parasol-toast-item]', { hasText: 'Undone' }).locator('[data-toast-action]')).toHaveText(/Redo/)
	})

	test('Delete on rows ticked in the gutter deletes them, with an Undo toast; ⌘Z brings them back', async ({ page }) => {
		await fresh(page)
		await tableRow(page, 'f3').getByTestId('row-pick').click()
		await tableRow(page, 'f4').getByTestId('row-pick').click({ modifiers: ['Shift'] })
		await page.keyboard.press('Delete')
		await expect(tableRow(page, 'f3')).toHaveCount(0)
		await expect(tableRow(page, 'f4')).toHaveCount(0)
		await expect(undoIn(page, 'Deleted 2 rows')).toBeVisible()
		await page.keyboard.press('ControlOrMeta+z')
		await expect(tableRow(page, 'f3')).toHaveCount(1)
		await expect(tableRow(page, 'f4')).toHaveCount(1)
		// Undoing the delete takes its toast away.
		await expect(toast(page, 'Deleted 2 rows')).toHaveCount(0)

		// ⌫ does the same, and the toast's Undo puts the row back in its place.
		const name = await featureOf(page, 'f3')
		await page.keyboard.press('Escape')
		await expect(page.locator('[data-testid="table"] [data-row-id][aria-selected="true"]')).toHaveCount(0)
		await tableRow(page, 'f3').getByTestId('row-pick').click()
		await page.keyboard.press('Backspace')
		await expect(tableRow(page, 'f3')).toHaveCount(0)
		await undoIn(page, `Deleted ${name}`).click()
		await expect(tableRow(page, 'f3')).toHaveCount(1)
		const order = await page.locator('[data-testid="table"] [data-row-id]').evaluateAll((els) => els.slice(0, 4).map((e) => e.getAttribute('data-row-id')))
		expect(order).toEqual(['f1', 'f2', 'f3', 'f4'])
	})

	test('⌘/ opens the row’s menu with focus in it, and its items show their keys', async ({ page }) => {
		await fresh(page)
		await cell(page, 'f2', 'phase').click()
		await page.keyboard.press('Escape') // a click on a number edits it; Esc steps out to selected
		await page.keyboard.press('ControlOrMeta+/')
		const menu = page.getByRole('menu')
		await expect(menu).toBeVisible()
		await expect(menu.getByRole('menuitem').first()).toBeFocused()
		await expect(menu.getByTestId('menu-open')).toContainText('↵')
		await page.keyboard.press('Escape')
		await expect(menu).toHaveCount(0)
		await expect(page.getByTestId('table')).toBeFocused()

		// With a row ticked in the gutter it opens there too, and Delete shows ⌫.
		await tableRow(page, 'f4').getByTestId('row-pick').click()
		await page.keyboard.press('ControlOrMeta+/')
		await expect(menu.getByRole('menuitem').first()).toBeFocused()
		await expect(menu.getByTestId('menu-delete')).toContainText('⌫')
	})

	test('the row menu’s Delete shows the toast, and Undo restores', async ({ page }) => {
		await fresh(page)
		const name = await featureOf(page, 'f6')
		await cell(page, 'f6', 'phase').click({ button: 'right' })
		await page.getByTestId('menu-delete').click()
		await expect(tableRow(page, 'f6')).toHaveCount(0)
		await undoIn(page, `Deleted ${name}`).click()
		await expect(tableRow(page, 'f6')).toHaveCount(1)
	})

	test('⌘Z undoes a delete once, whether focus is in the view or nowhere (the app’s Toaster has undoKey)', async ({ page }) => {
		await fresh(page)
		// An edit first, so a second undo would show: it would bring this value back.
		const notes = cell(page, 'f2', 'notes')
		await notes.click()
		await page.keyboard.press('Escape')
		await page.keyboard.press('Delete')
		await expect(notes).toHaveText('')

		// Focus in the view: the view takes ⌘Z, and the toast doesn't undo a second time.
		await cell(page, 'f6', 'phase').click({ button: 'right' })
		await page.getByTestId('menu-delete').click()
		await expect(tableRow(page, 'f6')).toHaveCount(0)
		await expect(page.getByTestId('table')).toBeFocused()
		await page.keyboard.press('ControlOrMeta+z')
		await expect(tableRow(page, 'f6')).toHaveCount(1)
		await expect(notes).toHaveText('')

		// Focus nowhere (the body): the app's Toaster takes ⌘Z and runs the toast's Undo, once.
		const name = await featureOf(page, 'f6')
		await cell(page, 'f6', 'phase').click({ button: 'right' })
		await page.getByTestId('menu-delete').click()
		await expect(tableRow(page, 'f6')).toHaveCount(0)
		await expect(undoIn(page, `Deleted ${name}`)).toHaveAttribute('aria-keyshortcuts', /\+Z$/)
		await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
		await page.keyboard.press('ControlOrMeta+z')
		await expect(tableRow(page, 'f6')).toHaveCount(1)
		await expect(toast(page, `Deleted ${name}`)).toHaveCount(0)
		await expect(notes).toHaveText('')
	})

	test('the bulk bar’s Delete shows the toast, and Undo restores', async ({ page }) => {
		await fresh(page)
		await tableRow(page, 'f2').getByTestId('row-pick').click()
		await tableRow(page, 'f4').getByTestId('row-pick').click({ modifiers: ['Shift'] })
		await page.getByTestId('bulk-delete').click()
		await expect(tableRow(page, 'f3')).toHaveCount(0)
		await undoIn(page, 'Deleted 3 rows').click()
		for (const r of ['f2', 'f3', 'f4']) await expect(tableRow(page, r)).toHaveCount(1)
	})

	test('a page’s Delete shows the toast, and Undo brings the row back', async ({ page }) => {
		await fresh(page)
		const name = await featureOf(page, 'f7')
		await cell(page, 'f7', 'phase').click()
		await page.keyboard.press('Escape') // a click on a number edits it; Esc steps out to selected
		await page.keyboard.press('ControlOrMeta+Enter')
		await expect(pane(page)).toBeInViewport()
		await page.getByTestId('page-more').click()
		await page.getByTestId('page-delete').click()
		await expect(tableRow(page, 'f7')).toHaveCount(0)
		await undoIn(page, `Deleted ${name}`).click()
		await expect(tableRow(page, 'f7')).toHaveCount(1)
	})
})

for (const [name, testid] of [
	['List', 'list'],
	['Gallery', 'gallery'],
	['Board', 'board'],
] as const) {
	test(`${name}: the sidebar puts focus in it, ↓ ⌘↵ opens (↵ doesn’t), Esc closes and ↓ goes on from that row`, async ({ page }) => {
		await fresh(page)
		await goTo(page, STARTER[name])
		const root = page.getByTestId(testid)
		await expect(root).toBeVisible()
		// Focus went to the view, not the sidebar row, and quietly: nothing is selected yet.
		await expect(root).toBeFocused()
		await expect(page.locator('[data-row-id][aria-selected="true"]')).toHaveCount(0)

		await page.keyboard.press('ArrowDown')
		const first = await picked(page)
		expect(first).toBeTruthy()
		await page.keyboard.press('Enter')
		await expect(pane(page)).not.toBeInViewport()
		await page.keyboard.press('ControlOrMeta+Enter')
		await expect(pane(page)).toBeInViewport()
		await expect(title(page)).not.toHaveValue('')

		await page.keyboard.press('Escape')
		await expect(pane(page)).not.toBeInViewport()
		await expect(root).toBeFocused()
		// Still on the row that was open: ↓ moves to the next one, not back to the first.
		await expect(page.locator(`[data-row-id="${first}"]`).first()).toHaveAttribute('aria-selected', 'true')
		await page.keyboard.press('ArrowDown')
		const second = await picked(page)
		expect(second).toBeTruthy()
		expect(second).not.toBe(first)
		await page.keyboard.press('ArrowUp')
		expect(await picked(page)).toBe(first)
	})
}

test('Tab into a list, gallery or board shows where the keys are: a ring on the view, then on its item', async ({ page }) => {
	for (const [name, testid] of [
		['List', 'list'],
		['Gallery', 'gallery'],
		['Board', 'board'],
	] as const) {
		await fresh(page)
		await goTo(page, STARTER[name])
		const root = page.getByTestId(testid)
		await root.focus()
		// From the search field's side of it, as a person tabs.
		await page.keyboard.press('Shift+Tab')
		await page.keyboard.press('Tab')
		await expect(root, name).toBeFocused()
		await expect(root, name).toHaveCSS('outline-style', 'solid')
		await page.keyboard.press('ArrowDown')
		await expect(root, name).not.toHaveCSS('outline-style', 'solid')
		await expect(page.locator('[data-row-id][aria-selected="true"]').first(), name).toHaveCSS('outline-style', 'solid')
	}
})

test('a toast stays usable over an open dialog', async ({ page }) => {
	await fresh(page)
	await cell(page, 'f2', 'phase').click()
	await page.keyboard.press('Escape')
	await page.keyboard.press('ControlOrMeta+/')
	await page.getByRole('menuitem', { name: /Delete/ }).click()
	await expect(tableRow(page, 'f2')).toHaveCount(0)
	await page.keyboard.press('ControlOrMeta+Comma')
	const dialog = page.locator('.parasol-settings-dialog')
	await expect(dialog).toBeVisible()
	const undo = undoIn(page, /^Deleted/)
	// A real press lands on it, not on the dialog's scrim, and leaves the dialog open.
	await undo.click()
	await expect(tableRow(page, 'f2')).toHaveCount(1)
	await expect(dialog).toBeVisible()
})

test('List: ⌘/ opens the selected row’s menu with focus in it; Delete deletes it with an Undo toast', async ({ page }) => {
	await fresh(page)
	await goTo(page, STARTER.List)
	const list = page.getByTestId('list')
	await expect(list).toBeFocused()
	await page.keyboard.press('ArrowDown')
	await page.keyboard.press('ArrowDown')
	const id = (await picked(page))!
	const item = list.locator(`[data-row-id="${id}"]`)

	await page.keyboard.press('ControlOrMeta+/')
	const menu = page.getByRole('menu')
	await expect(menu).toBeVisible()
	await expect(menu.getByRole('menuitem').first()).toBeFocused()
	await expect(menu.getByTestId('menu-delete')).toContainText('⌫')
	await page.keyboard.press('Escape')
	await expect(menu).toHaveCount(0)
	await expect(list).toBeFocused()

	await page.keyboard.press('Delete')
	await expect(item).toHaveCount(0)
	const t = toast(page, /^Deleted /)
	await expect(t).toBeVisible()
	await expect(t).not.toContainText('rows')
	await t.locator('[data-toast-action]', { hasText: 'Undo' }).click()
	await expect(item).toHaveCount(1)
})

test('Esc in the page closes it, puts focus back in the list, and ↓ goes on from its row', async ({ page }) => {
	await fresh(page)
	await goTo(page, STARTER.List)
	const items = page.getByTestId('list-item')
	const third = await items.nth(2).getAttribute('data-row-id')
	const fourth = await items.nth(3).getAttribute('data-row-id')
	await items.nth(2).click({ position: { x: 300, y: 20 } })
	await expect(pane(page)).toBeInViewport()
	await pane(page).focus()
	await page.keyboard.press('Escape')
	await expect(pane(page)).not.toBeInViewport()
	await expect(page.getByTestId('list')).toBeFocused()
	await page.keyboard.press('ArrowDown')
	expect(await picked(page)).toBe(fourth)
	expect(third).not.toBe(fourth)
})

test('a list over a source that can’t add rows: ↓ then ⌘↵ opens with focus nowhere, and load takes no focus', async ({ page }) => {
	// As the ViewHost example's Journal: rows written by code (addRow: false), a few of them, its own empty state.
	await page.goto('/#/perf?rows=4&add=0&kind=list&empty=1')
	await expect(page.getByTestId('list-item').first()).toBeVisible()
	// Arriving doesn't take focus.
	expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
	await page.keyboard.press('ArrowDown')
	await expect(page.getByTestId('list')).toBeFocused()
	expect(await picked(page)).toBe('p1')
	await page.keyboard.press('ControlOrMeta+Enter')
	await expect(pane(page)).toBeInViewport()
	await expect(title(page)).toHaveValue('Work 1')
	await page.keyboard.press('Escape')
	await page.keyboard.press('ArrowDown')
	expect(await picked(page)).toBe('p2')
})

for (const [dir, how] of [
	['row', 'side by side: the left one'],
	['col', 'stacked: the top one'],
] as const) {
	test(`two views ${how} takes a key pressed with focus nowhere`, async ({ page }) => {
		await page.goto(`/#/perf?part=two&dir=${dir}`)
		const a = page.getByTestId('half-a')
		const b = page.getByTestId('half-b')
		await expect(a.getByTestId('list-item').first()).toBeVisible()
		await expect(b.getByTestId('list-item').first()).toBeVisible()
		const boxA = (await a.boundingBox())!
		const boxB = (await b.boundingBox())!
		if (dir === 'row') expect(boxA.x).toBeLessThan(boxB.x)
		else expect(boxA.y).toBeLessThan(boxB.y)
		expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
		await page.keyboard.press('ArrowDown')
		await expect(a.getByTestId('list')).toBeFocused()
		expect(await picked(page)).toBe('a1')
		await expect(b.locator('[aria-selected="true"]')).toHaveCount(0)
	})
}

test.describe('ViewHost on its own, with no app keys (part:viewhost)', () => {
	test('`/` puts the caret in the view’s search; typed in a field it is just a character', async ({ page }) => {
		await page.goto('/#/part/part:viewhost')
		const visit = page.getByTestId('visit-view')
		await visit.getByRole('grid').focus()
		await page.keyboard.press('/')
		const search = visit.getByRole('searchbox', { name: 'Search this view' }).or(visit.getByRole('textbox', { name: 'Search this view' }))
		await expect(search).toBeFocused()
		await page.keyboard.type('a/b')
		await expect(search).toHaveValue('a/b')
	})

	test('a failed load draws the view’s error state with Retry; with rows in, a failed reload keeps them and says so', async ({ page }) => {
		await page.goto('/#/part/part:viewhost')
		const box = page.getByTestId('example-viewhost-error')
		await expect(box.getByTestId('view-error')).toContainText("Couldn't load these rows")
		await expect(box.getByTestId('view-error')).toContainText('The network didn’t answer')
		await box.getByTestId('view-retry').click()
		await expect(box.getByTestId('view-error')).toHaveCount(0)
		await expect(box.getByRole('row').nth(1)).toBeVisible()
		await page.getByTestId('example-failed').click()
		await expect(box.getByTestId('view-error-line')).toContainText('The network didn’t answer')
		await expect(box.getByRole('row').nth(1)).toBeVisible()
	})
})

markKnown()
