import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { STARTER, groupBy, groupHeadProblems, newRowInEdit, settingsPage } from './views-helpers'

async function openView(page: Page, name: string) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText(name, { exact: true }).first().click()
}

/** Press on `from`, move in steps to `to`, and hand back while still held (to look at the ghost). */
async function hold(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
	await page.mouse.move(from.x, from.y)
	await page.mouse.down()
	await page.mouse.move(to.x, to.y, { steps: 10 })
}

// An app's New (`host.addRow()`): the new row lands past the end of a long view, where the layout
// hasn't drawn it, and still comes into view with the caret in its title, in every layout.
for (const kind of ['table', 'list', 'gallery', 'board'])
	test(`${kind}: the app's New brings the new row into view with the caret in its title`, async ({ page }) => {
		await page.goto(`/#/perf?rows=600&kind=${kind}`)
		const id = await newRowInEdit(page)
		await page.keyboard.type('Fresh row')
		await page.keyboard.press('Enter')
		await expect(page.locator(`[data-row-id="${id}"]`).first()).toContainText('Fresh row')
	})

// An app's ⌘K (the catalog's command palette, an `inFields` action run from the window) still opens
// while a value is typed into: the editor keeps the view's keys to itself, not the app's.
for (const field of ['feature', 'effort'])
	test(`⌘K opens the app's palette while a table's ${field} value is edited`, async ({ page }) => {
		await openView(page, 'All features')
		const cell = page.locator(`[data-cell][data-field="${field}"]`).first()
		await cell.click()
		// Typing starts an edit (type-to-edit).
		await page.keyboard.type('7')
		await expect(cell.locator('textarea, input')).toBeFocused()
		await page.keyboard.press('ControlOrMeta+k')
		await expect(page.getByPlaceholder('Search commands, parts, rules and tokens')).toBeFocused()
	})

test('the list shows each item with its values underneath, and drags to reorder', async ({ page }) => {
	await openView(page, 'Feature list')
	const items = page.getByTestId('list-item')
	await expect(items.first()).toContainText('Drag down the row gutter')
	await expect(items.first().getByTestId('item-fields')).toContainText('Selection')
	const second = await items.nth(1).getAttribute('data-row-id')
	const a = (await items.first().boundingBox())!
	const c = (await items.nth(2).boundingBox())!
	await hold(page, { x: a.x + 80, y: a.y + a.height / 2 }, { x: c.x + 80, y: c.y + c.height - 4 })
	await expect(page.getByTestId('drag-ghost')).toBeVisible()
	await expect(page.getByTestId('drop-line')).toBeVisible()
	await page.mouse.up()
	await expect(page.getByTestId('drag-ghost')).toHaveCount(0)
	await expect(items.first()).toHaveAttribute('data-row-id', second!)
	await expect(items.nth(2)).toContainText('Drag down the row gutter')
})

test('a list row\'s page icon (a set icon, an emoji or the default) is centered on its title\'s first line, at any text size', async ({ page }) => {
	await openView(page, 'Feature list')
	await expect(page.getByTestId('list-item').first()).toBeVisible()
	for (const size of ['', '1.5em']) {
		const offsets = await page.evaluate((size) => {
			const seen: Record<string, number> = {}
			for (const line of document.querySelectorAll<HTMLElement>('.dv-title-line')) {
				line.style.fontSize = size
				const icon = line.querySelector(':scope > .dv-list-icon')
				const title = line.lastElementChild
				if (!icon || !title) continue
				const kind = icon.querySelector('[data-icon-type]')?.getAttribute('data-icon-type') ?? 'default'
				const i = icon.getBoundingClientRect()
				const t = title.getBoundingClientRect()
				seen[kind] ??= Math.abs(i.top + i.height / 2 - (t.top + parseFloat(getComputedStyle(title).lineHeight) / 2))
			}
			return seen
		}, size)
		expect(Object.keys(offsets).sort()).toEqual(['default', 'emoji', 'icon'])
		for (const off of Object.values(offsets)) expect(off).toBeLessThan(0.5)
	}
})

test('the board puts groups in columns; dropping a card in another column sets its value', async ({ page }) => {
	await openView(page, 'By status')
	const columns = page.getByTestId('board-column')
	await expect(columns).toHaveCount(4)
	const idea = page.locator('[data-testid="board-column"][data-key="idea"]')
	const done = page.locator('[data-testid="board-column"][data-key="planned"]')
	await expect(done.getByTestId('card')).toHaveCount(0)
	const card = idea.getByTestId('card').first()
	const title = (await card.locator('.dv-title').textContent())!
	const from = (await card.boundingBox())!
	const to = (await done.locator('[data-drop-group]').boundingBox())!
	await hold(page, { x: from.x + 40, y: from.y + 12 }, { x: to.x + to.width / 2, y: to.y + 20 })
	await expect(page.getByTestId('drag-ghost')).toBeVisible()
	await page.mouse.up()
	await expect(done.getByTestId('card')).toHaveCount(1)
	await expect(done.getByTestId('card')).toContainText(title)
	await page.keyboard.press('Meta+z')
	await expect(done.getByTestId('card')).toHaveCount(0)
})

// A board shares its edges: a column's name starts where its cards start and its New ends where they
// end, and values that wrap onto more lines of a card start every line at the same x. A list's rows
// start 8px in and end 16px in, where the scrollbar's kept room is (design rule 37).
test('a board column and its cards share their side edges; a list row is inset 8px, and more only at the end, for the scrollbar', async ({ page }) => {
	await openView(page, 'By status')
	const column = page.getByTestId('board-column').first()
	await expect(column.getByTestId('card').first()).toBeVisible()
	const edges = await column.evaluate((col) => {
		const head = col.querySelector('[data-testid="board-column-head"]')!
		const card = col.querySelector('[data-testid="card"]')!.getBoundingClientRect()
		const lines = [...col.querySelectorAll('[data-testid="item-fields"]')].map((f) => {
			const starts = new Map<number, number>()
			for (const v of f.children) {
				const top = Math.round(v.getBoundingClientRect().top)
				if (!starts.has(top)) starts.set(top, (v.querySelector('.parasol-tag') ?? v).getBoundingClientRect().left)
			}
			return [...starts.values()]
		})
		return {
			name: head.querySelector('.parasol-tag')!.getBoundingClientRect().left - card.left,
			add: head.querySelector('[data-testid="board-add"]')!.getBoundingClientRect().right - card.right,
			lines: lines.filter((l) => l.length > 1),
		}
	})
	expect(Math.abs(edges.name)).toBeLessThanOrEqual(0.5)
	expect(Math.abs(edges.add)).toBeLessThanOrEqual(0.5)
	expect(edges.lines.length).toBeGreaterThan(0)
	for (const l of edges.lines) expect(Math.max(...l) - Math.min(...l)).toBeLessThanOrEqual(0.5)
	await openView(page, 'Feature list')
	const inset = await page.locator('.dv-list').evaluate((list) => {
		const l = list.getBoundingClientRect()
		const row = list.querySelector('[data-row-id]')!.getBoundingClientRect()
		return { start: row.left - l.left, end: l.right - row.right }
	})
	expect(Math.abs(inset.start - 8)).toBeLessThanOrEqual(0.5)
	expect(Math.abs(inset.end - 16)).toBeLessThanOrEqual(0.5)
})

// A click on a value edits it there, as a table's cell does; the title still opens the row.
for (const view of ['By status', 'Feature list'])
	test(`${view}: a click on a value edits it there; a click on the title opens the row`, async ({ page }) => {
		await openView(page, view)
		const item = page.locator('[data-testid="card"], [data-testid="list-item"]').first()
		const value = item.locator('[data-set-field="priority"]')
		await expect(value).toHaveRole('button')
		await value.click()
		await expect(page.getByTestId('bulk-editor').getByRole('option').first()).toBeVisible()
		await page.keyboard.press('Escape')
		await expect(page.getByTestId('bulk-editor')).toHaveCount(0)
		await item.locator('.dv-title-text').first().click()
		await expect(page.getByTestId('bulk-editor')).toHaveCount(0)
		await expect(page.getByTestId('item-page')).toBeVisible()
	})

test('a board column collapses to a strip and adds rows with its value', async ({ page }) => {
	await openView(page, 'By status')
	const done = page.locator('[data-testid="board-column"][data-key="planned"]')
	await done.getByTestId('board-new').click()
	await expect(done.getByTestId('card')).toHaveCount(1)
	// The new card opens its title to type into; Enter keeps it.
	await page.keyboard.press('Enter')
	await done.getByRole('button', { name: 'Collapse Planned' }).click()
	await expect(page.getByTestId('board-strip')).toHaveCount(1)
	// The strip keeps the option's pill and shows the bare count under it.
	await expect(page.getByTestId('board-strip').locator('.parasol-tag')).toHaveText('Planned')
	await expect(page.getByTestId('board-strip-count')).toHaveText('1')
	await page.getByTestId('board-strip').click()
	await expect(page.getByTestId('board-column')).toHaveCount(4)
})

test('a card shows the tags that fit and "+N" for the rest, none past its edge', async ({ page }) => {
	await openView(page, 'By status')
	// "Show and hide properties" lands in three places. Its card has room for all three, until its column is narrower.
	const card = page.getByTestId('card').filter({ hasText: 'Show and hide properties' }).first()
	const lands = card.locator('[data-field="lands"]')
	await expect(lands.locator('.parasol-tag-list-item')).toHaveCount(3)
	const more = lands.locator('.parasol-tag-list-more:not([data-over])')
	await expect(more).toHaveCount(0)
	await page.addStyleTag({ content: '[data-testid="board-column"] { width: 150px !important; }' })
	await expect(more).toBeVisible()
	await expect(more).toHaveText(/^\+[12]$/)
	const shown = lands.locator('.parasol-tag-list-item:not([data-over]) .parasol-tag')
	expect(await shown.count()).toBeGreaterThan(0)
	expect(await shown.count()).toBeLessThan(3)
	// No tag on any card reaches past the card it sits on.
	const over = await page.getByTestId('card').evaluateAll((cards) =>
		cards.flatMap((c) => {
			const edge = c.getBoundingClientRect().right
			return [...c.querySelectorAll('.parasol-tag-list-item:not([data-over]) .parasol-tag, .parasol-tag-list-more:not([data-over])')].filter((t) => t.getBoundingClientRect().right > edge + 0.5).map((t) => t.textContent)
		}),
	)
	expect(over).toEqual([])
})

test('with names off a card value is bare, its name in a hover tooltip and a hidden label; its unit after it', async ({ page }) => {
	await openView(page, 'Pictures')
	await settingsPage(page, 'fields')
	await page.getByTestId('eye-effort').click()
	await page.keyboard.press('Escape')
	const card = page.getByTestId('card').first()
	await expect(card).toBeVisible()
	const effort = card.locator('.dv-line[data-field="effort"]')
	await expect(effort).toHaveCount(1)
	// No visible name and no type glyph, but a screen reader hears the name from a hidden label.
	await expect(effort.locator('.dv-name')).toHaveCount(0)
	await expect(effort.locator('svg')).toHaveCount(0)
	await expect(effort.locator('.sr-only')).toHaveText('Effort: ')
	await expect(effort.getByTestId('unit')).toHaveText(/h$/)
	await effort.hover()
	await expect(page.locator('#parasol-shell-tooltip')).toContainText('Effort')
	// The list's values work the same way.
	await openView(page, 'Feature list')
	const status = page.getByTestId('list-item').first().locator('.dv-field').first()
	await status.hover()
	await expect(page.locator('#parasol-shell-tooltip')).toBeVisible()
	// The table shows the unit too.
	await openView(page, 'Table')
	await expect(page.locator('[data-cell][data-row="f1"][data-field="effort"]').getByTestId('unit')).toHaveText(/h$/)
})

// Rule 82: in a dark theme a board card sits lighter than its column; in a light one it stays the
// page's card colour, lighter than the shaded well.
for (const theme of ['dark', 'nordDark', 'highContrastDark', 'solarizedDark', 'light', 'sepia', 'nordLight']) {
	test(`a board card is lighter than its column in ${theme} (rule 82)`, async ({ page }) => {
		await page.goto('/#/views')
		await page.evaluate((t) => {
			localStorage.removeItem('parasol-catalog:views')
			localStorage.setItem('parasol-catalog:theme', JSON.stringify({ choice: t }))
		}, theme)
		await page.reload()
		await page.locator('.parasol-desktop').getByText('By status', { exact: true }).first().click()
		await expect(page.locator('html')).toHaveClass(theme.endsWith('Dark') || theme === 'dark' ? /dark-mode/ : /light-mode/)
		const card = page.getByTestId('card').first()
		await expect(card).toBeVisible()
		const [cardL, columnL] = await card.evaluate((el) => {
			const probe = document.createElement('canvas').getContext('2d')!
			const lum = (c: string) => {
				probe.fillStyle = '#000'
				probe.fillStyle = c
				probe.fillRect(0, 0, 1, 1)
				const [r, g, b] = probe.getImageData(0, 0, 1, 1).data
				return 0.2126 * r + 0.7152 * g + 0.0722 * b
			}
			const column = el.closest('.dv-column')!
			return [lum(getComputedStyle(el).backgroundColor), lum(getComputedStyle(column).backgroundColor)]
		})
		expect(cardL).toBeGreaterThan(columnL)
	})
}

// With names off, a card's and a list row's values keep their names for a screen reader
// (the type icon before each is named for it; a tag, with no icon, has a hidden label; a tick box is
// a checkbox named for its property), and axe
// finds nothing in them, their grid rows included (a gallery's line of cards, a board's card).
for (const view of ['Gallery', 'List', 'Board']) {
	test(`${view} values with names off are named for assistive tech and pass axe`, async ({ page }) => {
		await openView(page, STARTER[view])
		const item = page.locator('[data-testid="card"], [data-testid="list-item"]').first()
		await expect(item).toBeVisible()
		const values = item.locator('[data-field]')
		expect(await values.count()).toBeGreaterThan(0)
		const unnamed = await values.evaluateAll((els) =>
			els
				.filter((el) => !el.querySelector('svg[role="img"][aria-label]') && !/\w:\s*$/.test(el.querySelector('.sr-only')?.textContent ?? '') && !el.querySelector('.dv-name') && !el.matches('[role="checkbox"][aria-label]') && !el.querySelector('[role="checkbox"][aria-label]'))
				.map((el) => (el as HTMLElement).dataset.field),
		)
		expect(unnamed).toEqual([])
		const { violations } = await new AxeBuilder({ page }).include('[data-testid="card"], [data-testid="list-item"]').analyze()
		expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
	})
}

// A list with nothing to show is still a grid that owns a row (its "No results" line, or
// Add row), so axe's aria-required-children passes.
test('an empty list passes axe', async ({ page }) => {
	await openView(page, 'Feature list')
	await page.getByTestId('search-button').click()
	await page.getByPlaceholder('Find rows').fill('zzzz nothing matches')
	const list = page.getByTestId('list')
	await expect(list).toContainText('No results for “zzzz nothing matches”.')
	const { violations } = await new AxeBuilder({ page }).include('[data-testid="list"]').analyze()
	expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
})

const grouped = [
	{ layout: 'board', view: 'By status' },
	{ layout: 'list', view: 'Feature list', group: 'status' },
	{ layout: 'gallery', view: 'Pictures', group: 'status' },
	{ layout: 'table', view: 'All features', group: 'status' },
]
for (const { layout, view, group } of grouped)
	test(`a ${layout}'s group headings stay one line with a bare count, however long the name`, async ({ page }) => {
		await openView(page, view)
		if (group) await groupBy(page, group)
		expect(await groupHeadProblems(page)).toEqual([])
	})
