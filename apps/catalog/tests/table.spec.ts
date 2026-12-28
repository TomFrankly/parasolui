import AxeBuilder from '@axe-core/playwright'
import { markKnown } from './known'
import { expect, test, type Page } from '@playwright/test'
import { chooseLayout, pickLayout, settingsPage } from './views-helpers'

/** A fresh page: no saved views, the sample data. */
async function open(page: Page) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await expect(page.getByTestId('table')).toBeVisible()
}

const cell = (page: Page, row: string, field: string) => page.locator(`[data-cell][data-row="${row}"][data-field="${field}"]`)

test('the fill handle selects down a column and Delete brings back the formula', async ({ page }) => {
	await open(page)
	await expect(page.getByTestId('overrides-label')).toHaveText('3')
	await cell(page, 'f1', 'label').scrollIntoViewIfNeeded()
	// A click types into the value; Esc steps back to it selected, with the fill handle.
	await cell(page, 'f1', 'label').click()
	await page.keyboard.press('Escape')
	const handle = page.getByTestId('fill-handle')
	const from = (await handle.boundingBox())!
	const to = (await cell(page, 'f10', 'label').boundingBox())!
	await page.mouse.move(from.x + 4, from.y + 4)
	await page.mouse.down()
	await page.mouse.move(to.x + 20, to.y + to.height / 2, { steps: 8 })
	// ⌥ on release only selects; a plain release fills (the next test).
	await page.keyboard.down('Alt')
	await page.mouse.up()
	await page.keyboard.up('Alt')
	await expect(page.getByTestId('status-selection')).toContainText('10 values')
	await page.keyboard.press('Delete')
	await expect(page.locator('[data-parasol-toast-item] [data-toast-title]').first()).toHaveText('Cleared a value')
	await expect(page.getByTestId('overrides-label')).toHaveText('2')
	await page.keyboard.press('Meta+z')
	await expect(page.getByTestId('overrides-label')).toHaveText('3')
})

test('dragging the fill handle fills the rows it adds', async ({ page }) => {
	await open(page)
	await cell(page, 'f1', 'label').scrollIntoViewIfNeeded()
	await cell(page, 'f1', 'label').click()
	await page.keyboard.press('Escape')
	const from = (await page.getByTestId('fill-handle').boundingBox())!
	const to = (await cell(page, 'f4', 'label').boundingBox())!
	await page.mouse.move(from.x + 4, from.y + 4)
	await page.mouse.down()
	await page.mouse.move(to.x + 20, to.y + to.height / 2, { steps: 8 })
	await page.mouse.up()
	await expect(page.locator('[data-parasol-toast-item] [data-toast-title]').first()).toHaveText('Filled 3 values')
})

test('the typed-over badge selects every typed value', async ({ page }) => {
	await open(page)
	await page.getByTestId('overrides-label').click()
	await expect(page.getByTestId('status-selection')).toContainText('3 typed over a formula')
	await page.keyboard.press('Backspace')
	await expect(page.getByTestId('overrides-label')).toHaveCount(0)
})

test('dragging over values selects a block, and typing fills all of it', async ({ page }) => {
	await open(page)
	await cell(page, 'f1', 'notes').scrollIntoViewIfNeeded()
	const s = (await cell(page, 'f1', 'notes').boundingBox())!
	const e = (await cell(page, 'f4', 'notes').boundingBox())!
	await page.mouse.move(s.x + 10, s.y + 10)
	await page.mouse.down()
	await page.mouse.move(e.x + 10, e.y + 10, { steps: 6 })
	await page.mouse.up()
	await expect(page.getByTestId('status-selection')).toContainText('4 values')
	await page.keyboard.type('Checked')
	await page.keyboard.press('Enter')
	for (const r of ['f1', 'f2', 'f3', 'f4']) await expect(cell(page, r, 'notes')).toContainText('Checked')
})

test('dragging down the row gutter selects rows; hidden rows leave the view', async ({ page }) => {
	await open(page)
	const pick = page.getByTestId('row-pick')
	const s = (await pick.nth(0).boundingBox())!
	const e = (await pick.nth(2).boundingBox())!
	await page.mouse.move(s.x + 10, s.y + 10)
	await page.mouse.down()
	await page.mouse.move(e.x + 10, e.y + 10, { steps: 6 })
	await page.mouse.up()
	await expect(page.getByTestId('bulk-count')).toHaveText('3 selected')
	await page.locator('[data-row-id="f1"]').hover()
	await page.locator('[data-row-id="f1"] [data-testid=grip]').click()
	await page.getByTestId('hide-row').click()
	await expect(page.locator('[data-row-id="f1"]')).toHaveCount(0)
	await expect(page.getByTestId('show-hidden')).toHaveAccessibleName('3 hidden rows')
})

test('a column freezes, hides, sorts and groups from its header', async ({ page }) => {
	await open(page)
	await page.getByTestId('header-menu-area').click()
	await page.getByTestId('freeze-area').click()
	await expect(cell(page, 'f1', 'area')).toHaveCSS('position', 'sticky')
	await page.getByTestId('header-menu-notes').click()
	await page.getByTestId('hide-notes').click()
	await expect(cell(page, 'f1', 'notes')).toHaveCount(0)
	await settingsPage(page, 'group')
	await page.getByTestId('group-field').click()
	await page.getByTestId('group-by-status').click()
	await expect(page.getByTestId('group-row').first()).toBeVisible()
})

test('Properties shows and hides fields, and filters narrow the rows', async ({ page }) => {
	await open(page)
	await settingsPage(page, 'fields')
	await page.getByTestId('eye-spec').click()
	await expect(cell(page, 'f1', 'spec')).toHaveCount(0)
	await page.keyboard.press('Escape')
	await page.getByTestId('panel-filter').click()
	await page.getByTestId('filter-add').click()
	await page.getByTestId('filter-add-feature').click()
	await page.getByTestId('filter-value').fill('column')
	await expect(page.locator('[data-row-id]')).not.toHaveCount(39)
	const n = await page.locator('[data-row-id]').count()
	expect(n).toBeGreaterThan(0)
})

test('the gallery shares the view and its selection', async ({ page }) => {
	await open(page)
	// The view's layout is in its settings (rule 100).
	await pickLayout(page, 'Gallery')
	await expect(page.getByTestId('gallery')).toBeVisible()
	// Settings open at Layout, then two cards picked (one selected row shows no selection bar, and
	// the bar takes the toolbar's tools while it shows), then Table.
	await page.getByTestId('settings-toggle').click()
	await page.getByTestId('settings-layout').click()
	await page.getByTestId('card').first().click({ modifiers: ['Meta'] })
	await page.getByTestId('card').nth(1).click({ modifiers: ['Meta'] })
	await expect(page.locator('[data-testid="card"][aria-selected="true"]')).toHaveCount(2)
	await chooseLayout(page, page.getByTestId('settings-panel'), 'Table')
	await expect(page.getByTestId('table')).toBeVisible()
	await expect(page.getByTestId('bulk-count')).toHaveText('2 selected')
})

test('a formula can replace the typed values', async ({ page }) => {
	await open(page)
	await page.getByTestId('header-menu-label').click()
	await page.getByTestId('formula-label').click()
	await expect(page.getByTestId('formula-dialog')).toBeVisible()
	await page.getByTestId('formula-replace').check()
	await page.getByTestId('formula-save').click()
	await expect(page.getByTestId('overrides-label')).toHaveCount(0)
	await expect(page.getByTestId('typed-over')).toHaveCount(0)
})

test('dragging a row or a column carries a ghost of it', async ({ page }) => {
	await open(page)
	const grip = page.getByTestId('grip').first()
	await page.getByTestId('row-pick').first().hover()
	const g = (await grip.boundingBox())!
	await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2)
	await page.mouse.down()
	await page.mouse.move(g.x + 20, g.y + 120, { steps: 8 })
	await expect(page.getByTestId('drag-ghost')).toBeVisible()
	await page.mouse.up()
	await expect(page.getByTestId('drag-ghost')).toHaveCount(0)

	const head = (await page.getByTestId('header-status').boundingBox())!
	await page.mouse.move(head.x + 30, head.y + head.height / 2)
	await page.mouse.down()
	await page.mouse.move(head.x + 260, head.y + head.height / 2, { steps: 8 })
	await expect(page.getByTestId('drag-ghost')).toBeVisible()
	await page.mouse.up()
	await expect(page.getByTestId('drag-ghost')).toHaveCount(0)
})

test('one click types into a value with the caret at its end, and a long value grows its row', async ({ page }) => {
	await open(page)
	const title = cell(page, 'f5', 'feature')
	const before = (await title.boundingBox())!.height
	await title.click({ position: { x: 20, y: 10 } })
	const field = title.locator('textarea')
	await expect(field).toBeFocused()
	expect(await field.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd, el.value.length])).toEqual([18, 18, 18])
	await page.keyboard.type(', and a good deal more text than one line of this column can ever hold')
	await page.keyboard.press('Escape')
	await expect(title).toHaveClass(/focus/)
	await expect(title).toContainText('Select all with ⌘A')
	await title.click({ position: { x: 20, y: 10 } })
	await page.keyboard.type(', and a good deal more text than one line of this column can ever hold')
	await page.keyboard.press('Tab')
	await expect(title).toContainText('ever hold')
	expect((await title.boundingBox())!.height).toBeGreaterThan(before + 15)
})

test('typing into a wrapped value keeps its row at the height of what is typed: nothing moves when the edit starts or ends', async ({ page }) => {
	await open(page)
	const notes = cell(page, 'f5', 'notes')
	await notes.scrollIntoViewIfNeeded()
	// Only the title wraps until a column is asked to.
	await page.getByTestId('header-menu-notes').click()
	await page.getByRole('menuitemcheckbox', { name: 'Wrap text' }).click()
	await page.keyboard.press('Escape')
	const below = async () => (await page.locator('[data-row-id="f6"]').boundingBox())!.y
	const near = async (y: number) => expect(Math.abs((await below()) - y)).toBeLessThan(0.5)
	const start = await below()
	await notes.click({ position: { x: 20, y: 10 } })
	await expect(notes.getByTestId('rich-field')).toBeFocused()
	await near(start)
	// The row grows with the lines typed, and the value shown takes the same height.
	await page.keyboard.type(' and a good deal more text than one line of this column can ever hold, and more')
	await expect.poll(below).toBeGreaterThan(start + 15)
	const grown = await below()
	await page.keyboard.press('Tab')
	await expect(notes).toContainText('and more')
	await near(grown)
	await notes.click({ position: { x: 20, y: 10 } })
	await expect(notes.getByTestId('rich-field')).toBeFocused()
	await near(grown)
	// It shrinks as lines go, and stays put when the edit ends.
	await page.keyboard.press('ControlOrMeta+a')
	await page.keyboard.type('Short')
	await expect.poll(below).toBeLessThan(grown)
	const short = await below()
	await page.keyboard.press('Enter')
	await expect(notes).toContainText('Short')
	await near(short)
})

test('the Open button hides the title under it, and a double-click on a picture opens the lightbox', async ({ page }) => {
	await open(page)
	const title = cell(page, 'f1', 'feature')
	await title.hover()
	const button = title.getByTestId('open-row')
	await expect(button).toBeVisible()
	const [face, back] = await button.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(document.body).backgroundColor])
	expect(face).toBe(back)
	await cell(page, 'f1', 'picture').dblclick()
	const box = page.locator('.media-lightbox')
	await expect(box).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(box).toBeHidden()
})

test('rows are whole pixels tall, and the gutter sits in the first line of a grown row', async ({ page }) => {
	await open(page)
	const got = await page.evaluate(() => {
		const rows = [...document.querySelectorAll('.dv-body .dv-row')]
		const tall = rows.find((r) => r.getBoundingClientRect().height > 50)!
		const top = tall.getBoundingClientRect().top
		const mid = (s: string) => {
			const r = tall.querySelector(s)!.getBoundingClientRect()
			return Math.round((r.top + r.bottom) / 2 - top)
		}
		return {
			// An inherited 20.3px leading made one-line rows 35.3px and drew the rules below faint, off the pixel grid.
			fractional: rows.filter((r) => r.getBoundingClientRect().height % 1 !== 0).length,
			grip: mid('.dv-grip'),
			n: mid('.dv-n'),
			// The row's number (and its box, in the same place) sits under the header's select-all box.
			under: Math.round(((r) => (r.left + r.right) / 2)(tall.querySelector('.dv-n')!.getBoundingClientRect()) - ((r) => (r.left + r.right) / 2)(document.querySelector('.dv-allbox')!.getBoundingClientRect())),
			firstLine: Math.round(parseFloat(getComputedStyle(document.querySelector('.dv-scroll')!).getPropertyValue('--rowh')) / 2),
		}
	})
	expect(got.fractional).toBe(0)
	expect([got.grip, got.n]).toEqual([got.firstLine, got.firstLine])
	expect(Math.abs(got.under)).toBe(0)
})

test('the frozen edge is a plain rule at rest and casts one unbroken shade once scrolled sideways', async ({ page }) => {
	await open(page)
	const shade = () =>
		page.evaluate(() => {
			const cells = [...document.querySelectorAll('.dv-body .dv-cell.lastfrozen')].slice(0, 4)
			return cells.map((c) => {
				const r = c.getBoundingClientRect()
				const a = getComputedStyle(c, '::after')
				// The slice runs from the cell's top to the bottom of its own row rule: slices meet, no gap at a rule.
				return { opacity: a.opacity, top: Math.round(r.top), bottom: Math.round(r.top + parseFloat(a.height)), next: Math.round(r.bottom), shadow: getComputedStyle(c).boxShadow }
			})
		})
	const rest = await shade()
	expect(rest.length).toBeGreaterThan(1)
	// No second line beside the column's own rule, and no shade before you scroll.
	for (const s of rest) expect([s.opacity, s.shadow]).toEqual(['0', 'none'])
	await page.locator('.dv-scroll').evaluate((s) => (s.scrollLeft = 200))
	await expect.poll(async () => (await shade()).every((s) => s.opacity === '1')).toBe(true)
	const on = await shade()
	for (let i = 0; i < on.length - 1; i++) expect(on[i].bottom).toBe(on[i + 1].top)
	await page.locator('.dv-scroll').evaluate((s) => (s.scrollLeft = 0))
	await expect.poll(async () => (await shade()).every((s) => s.opacity === '0')).toBe(true)
})

test('frozen columns cover the selection frame, fill handle and editor scrolled under them', async ({ page }) => {
	await open(page)
	// The frame is pointer-events: none; let it be hit so elementFromPoint finds it when it's on top.
	await page.addStyleTag({ content: '.dv-cell.in::after { pointer-events: auto !important; }' })
	const area = cell(page, 'f4', 'area')
	await area.click()
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('fill-handle')).toBeVisible()
	/** Scrolls so Area's right edge sits `inside` px left of the frozen Feature column's right edge. */
	const tuck = (inside: number) =>
		page.evaluate((inside) => {
			const s = document.querySelector('.dv-scroll')!
			const f = document.querySelector('[data-cell][data-row="f4"][data-field="feature"]')!.getBoundingClientRect()
			const a = document.querySelector('[data-cell][data-row="f4"][data-field="area"]')!.getBoundingClientRect()
			s.scrollLeft += a.right - (f.right - inside)
		}, inside)
	/** What's on top at a point, as "field/row" of its cell, or "fill" for the fill handle. */
	const top = (x: number, y: number) =>
		page.evaluate(([x, y]) => {
			const e = document.elementFromPoint(x, y)!
			if (e.closest('[data-testid=fill-handle]')) return 'fill'
			const c = e.closest<HTMLElement>('[data-cell]')
			return c ? `${c.dataset.field}/${c.dataset.row}` : e.className
		}, [x, y])
	await tuck(30)
	const a = (await area.boundingBox())!
	const x = a.x + a.width - 10
	// The frame's top edge lies on the rule above the row, and its sides and inside under Feature.
	for (const dy of [-1, -0.5, 0, 1]) expect(await top(x, a.y + dy)).toMatch(/^feature\/f[34]$/)
	expect(await top(x, a.y + a.height / 2)).toBe('feature/f4')
	// The fill handle, at the frame's bottom right corner.
	expect(await top(a.x + a.width - 1, a.y + a.height - 1)).toBe('feature/f4')
	expect(await top(a.x + a.width + 3, a.y + a.height + 3)).toMatch(/^feature\/f[45]$/)
	// Scrolled clear of Feature, the frame and handle are on top again.
	await tuck(-60)
	const b = (await area.boundingBox())!
	expect(await top(b.x + b.width - 1, b.y + b.height - 1)).toBe('fill')
	expect(await top(b.x + b.width - 20, b.y + 0.5)).toBe('area/f4')
	// A value being typed into goes under Feature too.
	await page.keyboard.press('Enter')
	await expect(area.locator('textarea, input').first()).toBeVisible()
	await tuck(30)
	const c = (await area.boundingBox())!
	expect(await top(c.x + c.width - 10, c.y + c.height / 2)).toBe('feature/f4')
})

test('a selected row tints its frozen cells opaquely, over what has scrolled under them', async ({ page }) => {
	await open(page)
	await page.getByTestId('row-pick').nth(3).click()
	await expect(page.getByTestId('bulk-count')).toHaveText('1 selected')
	const [bg, z] = await cell(page, 'f4', 'feature').evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).zIndex])
	// color-mix(… var(--background)) resolves to an opaque colour: no alpha.
	expect(bg).not.toMatch(/\/ 0?\.\d|rgba|transparent/)
	expect(Number(z)).toBeGreaterThan(Number(await cell(page, 'f4', 'area').evaluate((el) => getComputedStyle(el).zIndex)) || 0)
})

// Rule 89: a value typed in place is kept by the click away, and the click goes on (Google Sheets,
// Notion): it types into the value it lands on.
test('a click away from a value being typed keeps the text and goes on to what it lands on', async ({ page }) => {
	await open(page)
	const title = cell(page, 'f5', 'feature')
	await title.click({ position: { x: 20, y: 10 } })
	await page.keyboard.type(' (kept)')
	const other = cell(page, 'f8', 'feature')
	await other.click({ position: { x: 20, y: 10 } })
	await expect(title).toContainText('(kept)')
	await expect(other.locator('textarea')).toBeFocused()
	await expect(page.locator('.dv-edit')).toHaveCount(1)
})

// A new row's name, typed in place: one click on anything else keeps it and does what it was aimed at.
test('a click away from a new row’s name keeps the name and runs the click', async ({ page }) => {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText('Feature list', { exact: true }).first().click()
	await page.getByTestId('list-new').click()
	await expect(page.locator(':focus')).toBeEditable()
	await page.keyboard.type('Named in place')
	// A sidebar row: one click opens that view.
	await page.locator('.parasol-desktop').getByText('Pictures', { exact: true }).first().click()
	await expect(page.getByTestId('toolbar').getByRole('tab', { selected: true }).or(page.getByTestId('toolbar').getByRole('button', { pressed: true })).first()).toContainText('Pictures')
	await expect(page.getByText('Named in place').first()).toBeVisible()
	// A toolbar button: one click opens its panel.
	await page.locator('.parasol-desktop').getByText('Feature list', { exact: true }).first().click()
	await page.getByTestId('list-new').click()
	await expect(page.locator(':focus')).toBeEditable()
	await page.keyboard.type('Named again')
	const sort = page.getByTestId('toolbar').getByRole('button', { name: /sort/i }).first()
	await sort.click()
	await expect(sort).toHaveAttribute('aria-expanded', 'true')
	await expect(page.getByTestId('list-item').filter({ hasText: 'Named again' })).toHaveCount(1)
})

test('a click away from an open toolbar panel only closes it', async ({ page }) => {
	await open(page)
	await page.getByTestId('toolbar').getByRole('button', { name: /sort/i }).first().click()
	const panel = page.locator('[data-slot="popover-content"]')
	await expect(panel).toBeVisible()
	const other = cell(page, 'f8', 'feature')
	await other.click({ position: { x: 20, y: 10 } })
	await expect(panel).toHaveCount(0)
	await expect(page.locator('.dv-edit')).toHaveCount(0)
})

test('the header and row lines run to the pane edge once every column is sized (rule 78)', async ({ page }) => {
	await page.setViewportSize({ width: 1800, height: 900 })
	await open(page)
	// Keep two columns, so the table can be narrower than its pane.
	const menus = page.locator('[data-testid^="header-menu-"]')
	while ((await menus.count()) > 2) {
		const id = (await menus.last().getAttribute('data-testid'))!.slice('header-menu-'.length)
		await menus.last().click()
		await page.getByTestId(`hide-${id}`).click()
		await expect(page.getByTestId(`header-menu-${id}`)).toHaveCount(0)
	}
	// Sizing one column pins every column's width; narrowing it leaves the table narrower than its pane.
	const grip = page.locator('[data-testid^="resize-"]').first()
	const box = (await grip.boundingBox())!
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	await page.mouse.down()
	await page.mouse.move(box.x - 150, box.y + box.height / 2, { steps: 6 })
	await page.mouse.up()
	const edges = await page.getByTestId('table').evaluate((t) => {
		const sc = [t, ...t.querySelectorAll<HTMLElement>('*')].find((e) => e.scrollWidth >= e.clientWidth && getComputedStyle(e).overflowX !== 'visible' && e.querySelector('.dv-headrow'))!
		const right = sc.getBoundingClientRect().left + sc.clientWidth
		const head = t.querySelector('.dv-headrow')!.getBoundingClientRect().right
		const row = t.querySelector('[data-row-id]')!.getBoundingClientRect().right
		return { right: Math.round(right), head: Math.round(head), row: Math.round(row) }
	})
	expect(edges.head, JSON.stringify(edges)).toBe(edges.right)
	expect(edges.row, JSON.stringify(edges)).toBe(edges.right)
	// The add button stays at the start of its track, beside the last column.
	const add = (await page.getByTestId('add-property').boundingBox())!
	expect(add.x + add.width).toBeLessThan(edges.right - 100)
})

test('a new table counts its rows under the title column, and no count sits in the status bar', async ({ page }) => {
	await open(page)
	const first = page.locator('[data-testid^="summary-"]').first()
	await expect(first).toContainText('Count')
	await expect(first).toContainText(/\d/)
	await expect(page.getByTestId('status')).toHaveCount(0)
})

// With a rule in the filter, the Filter button draws its count beside the icon; its name is
// still its label (no aria-label to disagree with the count) and the count is "1 active". (Properties
// has no count: each badge counts one thing, as in Notion.)
test('a panel button with a count passes axe and says what the count means', async ({ page }) => {
	await open(page)
	await page.getByTestId('panel-filter').click()
	await page.getByTestId('filter-add').click()
	await page.getByTestId('filter-add-feature').click()
	await page.keyboard.press('Escape')
	await page.keyboard.press('Escape')
	const button = page.getByTestId('panel-filter')
	await expect(button).toHaveAccessibleName('Filter')
	await expect(button).toHaveAccessibleDescription('1 active')
	const { violations } = await new AxeBuilder({ page }).include('[data-testid="panel-filter"]').analyze()
	expect(violations.map((v) => v.id)).toEqual([])
})

markKnown()
