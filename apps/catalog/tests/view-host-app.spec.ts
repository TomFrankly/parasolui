import { expect, test } from '@playwright/test'

// ViewHost's row shown by the app (rowIn="app"), the app's items in the row menu, and an
// app's Rename starting the view's own rename in place.
const open = async (page: import('@playwright/test').Page) => {
	await page.goto('/#/solo/part:viewhost')
	const demo = page.getByTestId('example-app-row')
	await expect(demo.getByText('Groceries')).toBeVisible()
	// Built: every row is drawn, not only the first.
	await expect(demo.getByTestId('list-item')).not.toHaveCount(0)
	await expect(demo.getByText('Reading list')).toBeVisible()
	return demo
}

test('rowIn="app": opening a row draws no page; the app shows it and hears which', async ({ page }) => {
	const demo = await open(page)
	await demo.getByText('Lisbon in spring').dblclick()
	const pane = demo.getByTestId('writing-pane')
	await expect(pane.getByRole('heading', { name: 'Trip ideas' })).toBeVisible()
	await expect(pane.getByTestId('opened-by')).toHaveText(/^The view opened Trip ideas \(side\)/)
	// No row page, pane or dialog of the view's own.
	await expect(page.locator('[data-parasol-dock]', { has: page.getByText('Lisbon') })).toHaveCount(0)
	await expect(page.getByTestId('item-dialog')).toHaveCount(0)
	await expect(demo.locator('.dv-full')).toHaveCount(0)
	// The menu leaves out Open as a page.
	await demo.getByText('Groceries').click({ button: 'right' })
	const menu = page.getByTestId('context-menu')
	await expect(menu.getByRole('menuitem', { name: /^Open/ })).toHaveCount(1)
	await expect(menu.getByRole('menuitem', { name: 'Open as a page' })).toHaveCount(0)
	await menu.getByRole('menuitem', { name: /^Open/ }).click()
	await expect(pane.getByRole('heading', { name: 'Groceries' })).toBeVisible()
})

test('a click on the note already open calls onopen again', async ({ page }) => {
	const demo = await open(page)
	const said = demo.getByTestId('opened-by')
	const row = (text: string) => demo.getByTestId('list-item').getByText(text)
	await row('Oats, coffee').click()
	await expect(said).toHaveText('The view opened Groceries (side)')
	await row('Oats, coffee').click()
	await expect(said).toHaveText('The view opened Groceries (side), 2 times')
	await row('Lisbon in spring').click()
	await expect(said).toHaveText('The view opened Trip ideas (side)')
})

test('the app’s items show in the row menu, above Delete (here Move to Trash), and act on the row', async ({ page }) => {
	const demo = await open(page)
	// (A double-click on a title renames it; on the rest of the row it opens.)
	await demo.getByText('Reading list').click({ button: 'right' })
	const menu = page.getByTestId('context-menu')
	// The menu draws its items a beat after the click: read them once the app's is there.
	await expect(menu.getByTestId('menu-pin')).toBeVisible()
	const items = await menu.getByRole('menuitem').allInnerTexts()
	const pin = items.findIndex((t) => t.includes('Pin'))
	const del = items.findIndex((t) => t.includes('Move to Trash'))
	expect(pin).toBeGreaterThan(-1)
	expect(pin).toBeLessThan(del)
	await menu.getByTestId('menu-pin').click()
	await demo.getByText('Two novels').dblclick()
	await expect(demo.getByTestId('writing-pane').locator('.lucide-pin, [data-icon="lucide:pin"], svg')).not.toHaveCount(0)
	// ⌘/ opens the same menu from the keyboard, with Unpin now.
	await page.keyboard.press('ControlOrMeta+/')
	await expect(menu.getByTestId('menu-pin')).toHaveText(/Unpin/)
})

test('deleteWords: the app names the delete and its toast', async ({ page }) => {
	const demo = await open(page)
	await demo.getByText('Reading list').click({ button: 'right' })
	const menu = page.getByTestId('context-menu')
	await expect(menu.getByTestId('menu-delete')).toHaveText(/^Move to Trash/)
	await expect(menu.getByRole('menuitem', { name: /^Delete/ })).toHaveCount(0)
	await menu.getByTestId('menu-delete').click()
	await expect(page.getByText('Moved Reading list to the Trash').first()).toBeVisible()
	await expect(demo.getByText('Two novels')).toHaveCount(0)
})

test('host.rename(id) starts the view’s rename in place from an app command', async ({ page }) => {
	const demo = await open(page)
	await demo.getByText('Oats, coffee').dblclick()
	await demo.getByTestId('app-rename').click()
	const field = demo.getByRole('textbox')
	await expect(field).toBeFocused()
	await field.fill('Shopping')
	await page.keyboard.press('Enter')
	await expect(demo.getByTestId('writing-pane').getByRole('heading', { name: 'Shopping' })).toBeVisible()
})

test('host.addRow({ rename: false }) adds a row without starting its rename', async ({ page }) => {
	const demo = await open(page)
	await demo.getByTestId('app-new-note').click()
	await expect(demo.getByTestId('writing-pane').getByRole('heading', { name: 'Note 4' })).toBeVisible()
	await expect(demo.getByTestId('list-item').filter({ hasText: 'Note 4' })).toBeVisible()
	await expect(demo.getByRole('textbox')).toHaveCount(0)
})

test('rowDrop: a note dragged out of the list onto Pinned is pinned', async ({ page }) => {
	const demo = await open(page)
	const row = demo.getByTestId('list-item').filter({ hasText: 'Trip ideas' })
	const target = demo.getByTestId('pin-drop')
	const from = (await row.getByText('Lisbon in spring').boundingBox())!
	const to = (await target.boundingBox())!
	await page.mouse.move(from.x + 10, from.y + from.height / 2)
	await page.mouse.down()
	await page.mouse.move(from.x + 40, from.y + 30, { steps: 4 })
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 })
	await expect(target).toHaveAttribute('data-drop-inside', '')
	await page.mouse.up()
	await expect(target).not.toHaveAttribute('data-drop-inside', '')
	await expect(row.getByTestId('item-fields').getByRole('checkbox', { name: 'Pinned' })).toBeChecked()
	// Pinned now, it doesn't take the note again.
	await page.mouse.move(from.x + 10, from.y + from.height / 2)
	await page.mouse.down()
	await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 })
	await expect(target).not.toHaveAttribute('data-drop-inside', '')
	await page.mouse.up()
	await page.screenshot({ path: 'test-results/row-drop.png' })
})

// A row's values are the values alone, never a type's glyph; a checkbox is the table's tick box,
// named for its property, drawn empty when it isn't ticked.
test('row meta: values without type glyphs, a checkbox as a tick box, empty or ticked', async ({ page }) => {
	const demo = await open(page)
	const row = demo.getByTestId('list-item').filter({ hasText: 'Groceries' })
	const fields = row.getByTestId('item-fields')
	await expect(fields).toContainText('Oats, coffee')
	const pinned = fields.getByRole('checkbox', { name: 'Pinned' })
	const box = fields.locator('[data-field="pinned"] .parasol-check-mark')
	await expect(pinned).toHaveCount(1)
	await expect(pinned).not.toBeChecked()
	await expect(box).toBeVisible()
	await expect(fields.locator('svg')).toHaveCount(0)
	await row.getByText('Groceries').click({ button: 'right' })
	await page.getByTestId('context-menu').getByTestId('menu-pin').click()
	await expect(pinned).toBeChecked()
	await expect(box).toBeVisible()
	await expect(fields.locator('[data-field="pinned"]')).not.toContainText('Pinned')
	// The only glyph is the tick in its box.
	await expect(fields.locator('svg')).toHaveCount(1)
	await expect(box.locator('svg')).toHaveCount(1)
})
