import { devices, expect, test, type Locator, type Page } from '@playwright/test'
import { sweepBar } from '@parasolui/checks/bar-sweep'
import { join } from 'node:path'
import { REPO, buildApp, removeBuild, serve } from './perf/first-load'
import { finger, middleOf } from './views-helpers'

// A phone under a finger (iPhone 13: 390px, a coarse pointer, touch). No other spec runs with a coarse
// pointer, so no shared sweep sees what the kit does there: a table's Open shows with no hover, menus
// have 44px rows, and a row's page is a full-height sheet with its labels over their values.
const { defaultBrowserType: _, ...iphone } = devices['iPhone 13']
test.use(iphone)

const TOUCH = 44
/** A phone, and a window just under the phone breakpoint (720px): the CSS and `viewport.phone` agree all the way up. */
const PHONE_WIDTHS = [390, 640]

/** The catalog's views on fresh sample data, every view opening its rows as `openIn` says. */
async function views(page: Page, openIn?: 'center') {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await expect(page.locator('[data-row-id]').first()).toBeVisible()
	if (!openIn) return
	await page.evaluate((openIn) => {
		const key = 'parasol-catalog:views'
		const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
		const walk = (o: unknown): void => {
			if (Array.isArray(o)) o.forEach(walk)
			else if (o && typeof o === 'object') {
				if ('fields' in o && 'kind' in o) (o as { openIn?: string }).openIn = openIn
				Object.values(o).forEach(walk)
			}
		}
		walk(saved)
		localStorage.setItem(key, JSON.stringify(saved))
	}, openIn)
	await page.reload()
	await expect(page.locator('[data-row-id]').first()).toBeVisible()
}

const firstCell = (page: Page) => page.locator('[data-row-id]').first().locator('[data-cell]').first()
const openRow = (page: Page) => page.getByTestId('open-row').first()

test("a table's Open shows without a hover, and a tap on it opens the row", async ({ page }) => {
	await views(page)
	await expect(openRow(page)).toHaveCSS('opacity', '1')
	await expect(openRow(page)).toHaveAccessibleName('Open')
	await openRow(page).tap()
	const back = page.getByTestId('page-close')
	await expect(back).toHaveAccessibleName('Back')
	// Once the page has slid in.
	await expect(async () => {
		const box = (await back.boundingBox())!
		expect(Math.round(box.height)).toBeGreaterThanOrEqual(TOUCH)
		expect(Math.round(box.width)).toBeGreaterThanOrEqual(TOUCH)
	}).toPass()
})

test('a tap on a table value away from Open edits it in place', async ({ page }) => {
	await views(page)
	const cell = firstCell(page)
	const box = (await cell.boundingBox())!
	await page.touchscreen.tap(box.x + 12, box.y + box.height / 2)
	await page.touchscreen.tap(box.x + 12, box.y + box.height / 2)
	await expect(cell.locator(':is(input, textarea, [contenteditable="true"])')).toHaveCount(1)
	await expect(page.getByTestId('page-close')).toHaveCount(0)
})

test('a row page on a phone puts each label over its value', async ({ page }) => {
	await views(page)
	await openRow(page).tap()
	const props = page.getByTestId('page-properties')
	const label = (await props.locator('dt').first().boundingBox())!
	const value = (await props.locator('dd').first().boundingBox())!
	expect(value.y).toBeGreaterThanOrEqual(label.y + label.height - 1)
})

test('a row page’s text has 16px at each side on a phone', async ({ page }) => {
	await views(page)
	await openRow(page).tap()
	const column = page.locator('.dv-inner', { has: page.getByTestId('page-properties') })
	for (const width of PHONE_WIDTHS) {
		await page.setViewportSize({ width, height: 844 })
		await expect(column).toHaveCSS('padding-left', '16px')
		await expect(column).toHaveCSS('padding-right', '16px')
	}
	// Past the phone breakpoint it grows with the page again.
	await page.setViewportSize({ width: 1000, height: 844 })
	expect(parseFloat(await column.evaluate((el) => getComputedStyle(el).paddingLeft))).toBeGreaterThan(24)
})

test('a center peek is a full-height sheet with a 44px Close', async ({ page }) => {
	await views(page, 'center')
	await openRow(page).tap()
	const sheet = page.getByTestId('center-peek')
	await expect(sheet).toBeVisible()
	await expect(async () => {
		const box = (await sheet.boundingBox())!
		const vp = page.viewportSize()!
		expect(box.width).toBe(vp.width)
		expect(Math.round(box.height)).toBe(vp.height)
		expect(Math.round(box.y)).toBe(0)
	}).toPass()
	const close = sheet.getByTestId('page-close')
	await expect(close).toHaveAccessibleName('Close')
	expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(TOUCH)
	await close.tap()
	await expect(sheet).toBeHidden()
})

test('menu rows are 44px under a finger', async ({ page }) => {
	await views(page)
	await page.getByRole('button', { name: /^Views: | more$/ }).first().tap()
	const rows = page.locator('[role^="menuitem"]')
	await expect(rows.first()).toBeVisible()
	// Once it has grown in from 96% (menuMotionClass).
	await expect(async () => {
		for (const row of await rows.all()) expect(Math.round((await row.boundingBox())!.height)).toBeGreaterThanOrEqual(TOUCH)
	}).toPass()
})

/** The ids of the catalog's views of these layouts (the sample data's), first of each first. */
async function viewIds(page: Page, kinds: string[]) {
	return page.evaluate((kinds) => {
		const out: string[] = []
		const walk = (o: unknown): void => {
			if (Array.isArray(o)) o.forEach(walk)
			else if (o && typeof o === 'object') {
				const v = o as { id?: string; kind?: string; fields?: unknown }
				if (v.fields && kinds.includes(v.kind ?? '') && !out.some((id) => id === v.id)) out.push(v.id!)
				Object.values(o).forEach(walk)
			}
		}
		walk(JSON.parse(localStorage.getItem('parasol-catalog:views') ?? 'null'))
		return out
	}, kinds)
}

test('a tap on a list, gallery or board item opens its row', async ({ page }) => {
	await views(page)
	const ids = await viewIds(page, ['list', 'gallery', 'board'])
	expect(ids.length).toBeGreaterThanOrEqual(3)
	for (const id of ids) {
		await page.goto(`/#/views/${id}`)
		const item = page.locator('[data-row-id]').first()
		await expect(item).toBeVisible()
		const box = (await item.boundingBox())!
		await page.touchscreen.tap(box.x + box.width / 2, box.y + Math.min(box.height / 2, 20))
		await expect(page.getByTestId('page-close'), id).toHaveAccessibleName('Back')
	}
})

// A value in a row is 20px tall: under a finger it's part of the row, and the menu a long press opens sets it.
test('a tap on a value or a link in a list, gallery or board item opens its row, and Edit property lists every value shown', async ({ page }) => {
	await views(page)
	for (const id of await viewIds(page, ['list', 'gallery', 'board'])) {
		await page.goto(`/#/views/${id}`)
		const item = page.locator('[data-row-id]').first()
		await expect(item).toBeVisible()
		const value = item.locator(':is(.dv-field, .dv-line)[data-field]')
		const fields = await value.evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.field!))
		expect(fields.length, id).toBeGreaterThan(0)
		for (const field of new Set(fields)) {
			const at = await middleOf(item.locator(`:is(.dv-field, .dv-line)[data-field="${field}"]`).first())
			await page.touchscreen.tap(at.x, at.y)
			const back = page.getByTestId('page-close')
			await expect(back, `${id}: ${field}`).toHaveAccessibleName('Back')
			await expect(page.locator('[data-bits-floating-content-wrapper], [data-testid="bulk-editor"]'), `${id}: ${field}, nothing on the page pressed`).toHaveCount(0)
			await back.tap()
			await expect(back).toHaveCount(0)
		}
		const at = await middleOf(value.first())
		const f = await finger(page)
		await f.down(at.x, at.y)
		await f.rest()
		await f.up()
		await page.getByTestId('menu-edit-property').tap()
		for (const field of fields) await expect(page.getByTestId(`menu-edit-${field}`), id).toHaveCount(1)
		await page.keyboard.press('Escape')
		await page.keyboard.press('Escape')
		await expect(page.getByRole('menu')).toHaveCount(0)
	}
})

/** Opens a list view of the catalog's with these row options (ListRows), on fresh sample data. */
async function listWith(page: Page, list: Record<string, unknown>) {
	await views(page)
	const [id] = await viewIds(page, ['list'])
	await page.evaluate(
		({ id, list }) => {
			const key = 'parasol-catalog:views'
			const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
			const walk = (o: unknown): void => {
				if (Array.isArray(o)) o.forEach(walk)
				else if (o && typeof o === 'object') {
					if ('fields' in o && (o as { id?: string }).id === id) (o as { list?: unknown }).list = list
					Object.values(o).forEach(walk)
				}
			}
			walk(saved)
			localStorage.setItem(key, JSON.stringify(saved))
		},
		{ id, list },
	)
	await page.reload()
	await page.goto(`/#/views/${id}`)
	await expect(page.getByTestId('list-item').first()).toBeVisible()
}

for (const list of [{ check: 'tested' }, { check: 'tested', lines: 1 }, { check: 'tested', lines: 2 }] as const) {
	test(`a list row's checkbox (${'lines' in list ? `${list.lines} line${list.lines > 1 ? 's' : ''}` : 'as tall as it needs'}) takes a 44px touch, inside its own row`, async ({ page }) => {
		await listWith(page, list)
		const seen = await page.getByTestId('list-check-box').evaluateAll((boxes) =>
			boxes.slice(0, 5).map((box) => {
				const b = box.getBoundingClientRect()
				const row = box.closest('[data-row-id]')!.getBoundingClientRect()
				const [x, y] = [b.left + b.width / 2, b.top + b.height / 2]
				const reach = (dx: number, dy: number) => {
					let n = 0
					while (n < 60 && box.contains(document.elementFromPoint(x + dx * (n + 0.5), y + dy * (n + 0.5)))) n += 0.5
					return n
				}
				const [left, right, up, down] = [reach(-1, 0), reach(1, 0), reach(0, -1), reach(0, 1)]
				return { drawn: b.width, wide: left + right, tall: up + down, over: Math.max(row.top - (y - up), y + down - row.bottom) }
			}),
		)
		expect(seen.length).toBe(5)
		for (const s of seen) {
			expect(s.drawn).toBe(16)
			expect(s.wide).toBeGreaterThanOrEqual(TOUCH - 0.5)
			expect(s.tall).toBeGreaterThanOrEqual(TOUCH - 0.5)
			// Rows are 2px apart: short of that, no press reaches the next row's box.
			expect(s.over).toBeLessThan(2)
		}
	})
}

test('a one-line list row is two lines on a phone: the title whole, its values under it', async ({ page }) => {
	await page.goto('/#/solo/part:listrows')
	const row = page.getByTestId('example-list-inline').locator('[data-row-id]').first()
	await row.scrollIntoViewIfNeeded()
	const lines = () =>
		row.evaluate((el) => {
			const title = el.querySelector('[data-testid="title-text"]')!
			const values = [...el.querySelectorAll('.dv-field .dv-text')]
			return { cut: [title, ...values].filter((t) => t.scrollWidth > t.clientWidth).map((t) => t.textContent), under: values.every((v) => v.getBoundingClientRect().top >= title.getBoundingClientRect().bottom - 1) }
		})
	for (const width of [320, 390]) {
		await page.setViewportSize({ width, height: 844 })
		await expect.poll(lines, `${width}`).toEqual({ cut: [], under: true })
	}
	// With room for both, it's one line again.
	await page.setViewportSize({ width: 700, height: 844 })
	await expect.poll(async () => (await lines()).under).toBe(false)
})

test('view settings on a phone close an empty search row, and keep one with a search in it', async ({ page }) => {
	await views(page)
	await page.getByTestId('search-button').tap()
	await expect(page.getByTestId('search-row')).toBeVisible()
	await page.getByTestId('settings-toggle').tap()
	await expect(page.getByTestId('settings-panel')).toBeVisible()
	await expect(page.getByTestId('search-row')).toHaveCount(0)
	await page.getByTestId('settings-close').tap()
	await page.getByTestId('search-button').tap()
	await page.keyboard.type('fill')
	await page.getByTestId('settings-toggle').tap()
	await expect(page.getByTestId('settings-panel')).toBeVisible()
	await expect(page.getByTestId('search-row')).toBeVisible()
})

test('⋯ with only Undo and Redo in it waits for an edit, and no other control moves as it comes', async ({ page }) => {
	await page.goto('/#/solo/part:listrows')
	const view = page.getByTestId('example-list-inline')
	const bar = view.getByTestId('toolbar')
	await bar.scrollIntoViewIfNeeded()
	const at = () => bar.locator('button:not([data-testid="view-more"])').evaluateAll((els) => els.map((el) => `${el.getAttribute('data-testid')} ${Math.round(el.getBoundingClientRect().left)}`))
	const before = await at()
	await expect(bar.getByTestId('view-more')).toHaveCount(0)
	const spot = await middleOf(view.locator('[data-row-id]').first())
	const f = await finger(page)
	await f.down(spot.x, spot.y)
	await f.rest()
	await f.up()
	await page.getByTestId('menu-delete').tap()
	await expect(bar.getByTestId('view-more')).toBeVisible()
	expect(await at()).toEqual(before)
	const { bad, seen } = await sweepBar(page, { bar, host: view, from: 356, to: 280, by: 4, parts: 'button', least: TOUCH })
	expect(bad, seen.join(' ')).toEqual([])
	await bar.getByTestId('view-more').tap()
	await page.getByTestId('view-undo').tap()
	await expect(view.locator('[data-row-id]')).toHaveCount(4)
})

test('a toolbar with its view’s name, not tabs, shortens the name before it runs into Filter', async ({ page }) => {
	await page.goto('/#/solo/part:viewhost')
	const view = page.getByTestId('example-narrow')
	const { bad, seen } = await sweepBar(page, { bar: view.getByTestId('toolbar'), host: view, from: 340, to: 260, by: 5, parts: 'button' })
	expect(bad, seen.join(' ')).toEqual([])
})

test('a table row’s checkbox and Select all each take a 44px touch, and the grip a hold replaces is gone', async ({ page }) => {
	await views(page)
	await page.goto(`/#/views/${(await viewIds(page, ['table']))[0]}`)
	const picks = page.getByTestId('row-pick')
	await expect(picks.first()).toBeVisible()
	await expect(page.getByTestId('grip').first()).toBeHidden()
	const reach = (el: Element) => {
		const b = el.getBoundingClientRect()
		const [x, y] = [b.left + b.width / 2, b.top + b.height / 2]
		const run = (dx: number, dy: number) => {
			let n = 0
			while (n < 60 && el.contains(document.elementFromPoint(x + dx * (n + 0.5), y + dy * (n + 0.5)))) n += 0.5
			return n
		}
		return { wide: run(-1, 0) + run(1, 0), tall: run(0, -1) + run(0, 1) }
	}
	for (const target of [page.getByTestId('select-all'), picks.nth(0), picks.nth(1)]) {
		const r = await target.evaluate(reach)
		expect(r.wide).toBeGreaterThanOrEqual(TOUCH - 0.5)
		expect(r.tall).toBeGreaterThanOrEqual(TOUCH - 0.5)
	}
	// At its far edge, where the grip was.
	const at = (await picks.first().boundingBox())!
	await page.touchscreen.tap(at.x + 4, at.y + at.height / 2)
	await expect(page.getByTestId('select-all')).toHaveAttribute('aria-checked', 'mixed')
	await expect(page.locator('[data-testid="row-pick"]').first().locator('.dv-box svg')).toHaveCount(1)
})

// A long press opens the menu a right-click opens, and nothing else: no page, no edit, no text selected.
test('a long press on a table value, or a list, gallery or board item, opens its menu and nothing else', async ({ page }) => {
	await views(page)
	const ids = await viewIds(page, ['table', 'list', 'gallery', 'board'])
	expect(ids.length).toBeGreaterThanOrEqual(4)
	for (const id of ids) {
		await page.goto(`/#/views/${id}`)
		const item = page.locator('[data-row-id]').first()
		await expect(item).toBeVisible()
		// A table's title, on its text (its icon and Open are buttons of their own); an item's middle.
		const target = (await item.locator('[data-cell]').count()) ? item.locator('[data-cell] .dv-text').first() : item
		const at = await middleOf(target)
		const f = await finger(page)
		await f.down(at.x, at.y)
		await f.rest()
		await expect(page.getByRole('menu'), id).toBeVisible()
		await f.up()
		await expect(page.getByRole('menu'), id).toBeVisible()
		await expect(page.getByTestId('page-close'), id).toHaveCount(0)
		await expect(page.locator('[data-row-id] :is(input, textarea, [contenteditable="true"])'), id).toHaveCount(0)
		expect(await page.evaluate(() => String(getSelection() ?? '')), id).toBe('')
		await page.keyboard.press('Escape')
		await expect(page.getByRole('menu'), id).toHaveCount(0)
	}
})

/** The board's columns, and the cards in one. */
const columns = (page: Page) => page.locator('[data-testid="board"] > [data-column-key]')
const cardsIn = (page: Page, key: string) => page.locator(`[data-column-key="${key}"] [data-row-id]`)

test('a board card held, then dragged to the next column, moves there, with Undo', async ({ page }) => {
	await views(page)
	const [board] = await viewIds(page, ['board'])
	await page.goto(`/#/views/${board}`)
	await expect(page.locator('[data-row-id]').first()).toBeVisible()
	const [a, b] = await columns(page).evaluateAll((els) => els.slice(0, 2).map((el) => (el as HTMLElement).dataset.columnKey!))
	const card = cardsIn(page, a).first()
	const id = (await card.getAttribute('data-row-id'))!
	const before = { a: await cardsIn(page, a).count(), b: await cardsIn(page, b).count() }
	const target = (await columns(page).nth(1).boundingBox())!
	const f = await finger(page)
	const from = await middleOf(card)
	await f.down(from.x, from.y)
	await f.rest()
	// Short of the screen's edge, where the board would scroll on its own.
	await f.move(Math.min(target.x + 30, page.viewportSize()!.width - 60), target.y + 120)
	await f.up()
	await expect(page.locator(`[data-column-key="${b}"] [data-row-id="${id}"]`)).toHaveCount(1)
	await expect(cardsIn(page, a)).toHaveCount(before.a - 1)
	await expect(page.getByTestId('page-close')).toHaveCount(0)
	await page.locator('[data-parasol-toast-item] [data-toast-action]', { hasText: 'Undo' }).tap()
	await expect(page.locator(`[data-column-key="${a}"] [data-row-id="${id}"]`)).toHaveCount(1)
	await expect(cardsIn(page, b)).toHaveCount(before.b)
})

test('a quick swipe across a board scrolls it and moves no card', async ({ page }) => {
	await views(page)
	const [board] = await viewIds(page, ['board'])
	await page.goto(`/#/views/${board}`)
	const card = page.locator('[data-row-id]').first()
	await expect(card).toBeVisible()
	const id = (await card.getAttribute('data-row-id'))!
	const home = await card.evaluate((el) => (el as HTMLElement).dataset.group)
	const scrolled = () => page.getByTestId('board').evaluate((el) => el.scrollLeft)
	const f = await finger(page)
	const from = await middleOf(card)
	await f.down(from.x, from.y)
	await f.move(from.x - 200, from.y, 6)
	await f.up()
	await expect.poll(scrolled).toBeGreaterThan(0)
	await expect(page.locator(`[data-row-id="${id}"]`)).toHaveAttribute('data-group', home!)
	await expect(page.getByRole('menu')).toHaveCount(0)
	await expect(page.getByTestId('page-close')).toHaveCount(0)
})

test('a board column held by its header, then dragged to the start, moves there', async ({ page }) => {
	await views(page)
	const [board] = await viewIds(page, ['board'])
	await page.goto(`/#/views/${board}`)
	await expect(page.locator('[data-row-id]').first()).toBeVisible()
	const keys = () => columns(page).evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.columnKey!))
	const [first, second] = await keys()
	// The second column in view, the first half off the screen.
	await page.getByTestId('board').evaluate((el) => (el.scrollLeft = 150))
	const head = columns(page).nth(1).getByTestId('board-column-head')
	const box = (await head.boundingBox())!
	const f = await finger(page)
	// The header's empty middle, between its name and its buttons.
	await f.down(box.x + box.width / 2, box.y + box.height / 2)
	await f.rest()
	// Its menu opened on the hold; the drag closes it.
	await expect(page.getByRole('menu')).toBeVisible()
	// To the board's start edge: it scrolls back on its own, and the column lands first.
	await f.move(20, box.y + box.height / 2)
	await expect(page.getByRole('menu')).toHaveCount(0)
	await expect.poll(() => page.getByTestId('board').evaluate((el) => el.scrollLeft)).toBe(0)
	await f.up()
	await expect.poll(async () => (await keys()).slice(0, 2)).toEqual([second, first])
})

test('a table row held, then dragged down, moves below the next row', async ({ page }) => {
	await views(page)
	const rows = page.locator('[data-testid="table"] [data-row-id]')
	await expect(rows.first()).toBeVisible()
	const order = () => rows.evaluateAll((els) => els.slice(0, 3).map((el) => (el as HTMLElement).dataset.rowId!))
	const [one, two, three] = await order()
	const cellOf = (i: number) => rows.nth(i).locator('[data-cell]').nth(1)
	const from = await middleOf(cellOf(0))
	const to = (await rows.nth(2).boundingBox())!
	const f = await finger(page)
	await f.down(from.x, from.y)
	await f.rest()
	// Into the top half of the third row: the held row lands before it.
	await f.move(from.x, to.y + 4)
	await f.up()
	await expect.poll(order).toEqual([two, one, three])
})

test('a list row held, then dragged down, moves below the next row', async ({ page }) => {
	await views(page)
	const [list] = await viewIds(page, ['list'])
	await page.goto(`/#/views/${list}`)
	const rows = page.locator('[data-testid="list-item"]')
	await expect(rows.first()).toBeVisible()
	const order = () => rows.evaluateAll((els) => els.slice(0, 3).map((el) => (el as HTMLElement).dataset.rowId!))
	const [one, two, three] = await order()
	const from = await middleOf(rows.nth(0))
	const to = (await rows.nth(2).boundingBox())!
	const f = await finger(page)
	await f.down(from.x, from.y)
	await f.rest()
	await f.move(from.x, to.y + 4)
	await f.up()
	await expect.poll(order).toEqual([two, one, three])
})

test('the click after the tap that opens a menu runs no row, even with the menu over its button', async ({ page }) => {
	await page.goto('/#/solo/part:dropdownmenu')
	const trigger = page.locator('[data-testid="solo"] [data-slot="dropdown-menu-trigger"]').first()
	// The button low on the screen and the sheet with no slide: a row is under the finger at once.
	await page.addStyleTag({ content: `[data-phone-sheet] { animation: none !important } [data-testid="solo"] { transform: translateY(270px) }` })
	const at = await middleOf(trigger)
	await page.touchscreen.tap(at.x, at.y)
	const menu = page.getByRole('menu')
	await expect(menu).toBeVisible()
	expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[role="menuitem"]')?.textContent, at)).toContain('Rename')
	// Time for the click to land: a row that ran would have closed the menu.
	await page.waitForTimeout(400)
	await expect(menu).toBeVisible()
	await expect(page.getByText('Last action: nothing yet')).toBeVisible()
	await page.touchscreen.tap(at.x, at.y)
	await expect(page.getByText('Last action: Rename')).toBeVisible()
})

/** Tab all the way round from the top: whether focus was ever in `away`, and how many stops it made. */
async function tabsInto(page: Page, away: string) {
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
	let stops = 0
	for (let i = 0; i < 25; i++) {
		await page.keyboard.press('Tab')
		const at = await page.evaluate((away) => ({ on: document.activeElement !== document.body, away: !!document.activeElement?.closest(away) }), away)
		if (at.away) return { stops, away: true }
		if (at.on) stops++
	}
	return { stops, away: false }
}

/** How many things in `at` the browser gives a screen reader (its own accessibility tree, which leaves out what is inert; Playwright's roles don't). */
async function readOut(page: Page, at: string) {
	const cdp = await page.context().newCDPSession(page)
	const { result } = await cdp.send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(at)})` })
	const { nodes } = await cdp.send('Accessibility.queryAXTree', { objectId: result.objectId })
	await cdp.detach()
	return nodes.filter((n) => !n.ignored).length
}

// Each stays drawn while it is away, so the slide back starts with the tap: only `inert` keeps it out of reach.
for (const { name, id, open, screens } of [
	{ name: 'DesktopShell', id: 'part:desktopshell', open: (page: Page) => page.getByRole('button', { name: 'Files' }).tap(), screens: { home: '.parasol-desktop-shell[data-stack] .parasol-sidebar', page: '.parasol-desktop-shell[data-stack] .parasol-desktop-main' } },
	{ name: 'MasterDetail', id: 'part:masterdetail', open: (page: Page) => page.getByRole('option', { name: /Groceries/ }).tap(), screens: { home: '.parasol-stack-list', page: '.parasol-stack-detail' } },
]) {
	test(`${name}: the screen that is away stays drawn, out of reach of Tab and a screen reader`, async ({ page }) => {
		await page.goto(`/#/solo/${id}`)
		const { home, page: pushed } = screens
		const check = async (away: string, front: string) => {
			await expect(page.locator(away)).toHaveCSS('visibility', 'visible')
			await expect(page.locator(away)).toHaveJSProperty('inert', true)
			expect(await readOut(page, away)).toBe(0)
			expect(await readOut(page, front)).toBeGreaterThan(0)
			const tabs = await tabsInto(page, away)
			expect(tabs.stops).toBeGreaterThan(0)
			expect(tabs.away).toBe(false)
		}
		await check(pushed, home)
		await open(page)
		await expect(page.getByRole('button', { name: /^(Back|Notes)/ })).toBeVisible()
		await check(home, pushed)
		await page.getByRole('button', { name: /^(Back|Notes)/ }).tap()
		await check(pushed, home)
	})
}

test('a MasterDetail inside an open one keeps its own list in front', async ({ page }) => {
	await page.goto('/#/solo/part:masterdetail')
	await page.getByRole('option', { name: /Groceries/ }).tap()
	await expect(page.locator('.parasol-stack[data-open]')).toHaveCount(1)
	const at = await page.locator('.parasol-stack[data-open]').evaluate((outer) => {
		const inner = outer.cloneNode(true) as HTMLElement
		inner.removeAttribute('data-open')
		outer.querySelector('.parasol-stack-detail')!.append(inner)
		const moved = (pane: string) => getComputedStyle(inner.querySelector(`:scope > ${pane}`)!).transform
		return { list: moved('.parasol-stack-list'), detail: moved('.parasol-stack-detail') }
	})
	expect(at.list).toBe('none')
	expect(at.detail).not.toBe('none')
})

test('a tap in the room under a page’s text starts a line at its end', async ({ page }) => {
	await views(page)
	await openRow(page).tap()
	const text = page.locator('.dv-page .ProseMirror')
	await expect(text).toBeVisible()
	const lines = () => text.locator(':scope > *').count()
	// Down to the very end, where only the page's own padding is.
	const at = await page.locator('.dv-page .dv-scroll').evaluate(async (scroll) => {
		await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})))
		scroll.scrollTop = scroll.scrollHeight
		const box = scroll.getBoundingClientRect()
		return { x: box.left + box.width / 2, y: box.bottom - 12 }
	})
	expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.matches('.dv-scroll, .dv-inner'), at)).toBe(true)
	const before = await lines()
	await page.touchscreen.tap(at.x, at.y)
	await expect(text).toBeFocused()
	await page.keyboard.type('At the end')
	await expect(text.locator(':scope > *').last()).toHaveText('At the end')
	expect(await lines()).toBeGreaterThanOrEqual(before)
})

test('a tap in the margin beside a page’s text does nothing: no keyboard, no new line', async ({ page }) => {
	await views(page)
	await openRow(page).tap()
	const text = page.locator('.dv-page .ProseMirror')
	await expect(text).toBeVisible()
	const before = await text.innerHTML()
	const at = await page.locator('.dv-page .dv-scroll').evaluate(async (scroll) => {
		await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})))
		scroll.scrollTop = scroll.scrollHeight
		const box = scroll.getBoundingClientRect()
		const text = scroll.querySelector('.ProseMirror')!.getBoundingClientRect()
		return { x: box.left + 4, y: (Math.max(text.top, box.top) + text.bottom) / 2 }
	})
	expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.className, at)).toMatch(/dv-scroll|dv-inner/)
	await page.touchscreen.tap(at.x, at.y)
	// Time for a caret or a line that shouldn't come.
	await page.waitForTimeout(400)
	await expect(text).not.toBeFocused()
	expect(await text.innerHTML()).toBe(before)
})

test('a picker opens with the keyboard down: its search waits for a tap', async ({ page }) => {
	await page.goto('/#/solo/part:tilepicker')
	await page.locator('[data-testid="solo"] [aria-haspopup]').first().tap()
	const picker = page.getByRole('dialog')
	await expect(picker.getByRole('option').first()).toBeVisible()
	await expect(picker).toBeFocused()
	await picker.getByRole('combobox').tap()
	await expect(picker.getByRole('combobox')).toBeFocused()
})

/** A value's editor in a phone's sheet, and how each place that shows values opens one. */
const EDITORS = {
	'a table cell': async (page: Page, field: string) => {
		await views(page)
		const cell = page.locator(`[data-row-id="f1"] [data-cell][data-field="${field}"]`)
		await cell.scrollIntoViewIfNeeded()
		await cell.tap()
		return cell
	},
	'a list row': async (page: Page, field: string) => layoutValue(page, 'list', field),
	'a board card': async (page: Page, field: string) => layoutValue(page, 'board', field),
	'a row page': async (page: Page, field: string) => {
		await views(page)
		await openRow(page).tap()
		await page.getByTestId(`page-prop-${field}`).tap()
		return page.getByTestId('page-properties').locator(`dd[data-field="${field}"]`)
	},
}
async function layoutValue(page: Page, kind: string, field: string) {
	await views(page)
	const [id] = await viewIds(page, [kind])
	await page.goto(`/#/views/${id}`)
	const value = page.locator(`[data-row-id] :is(.dv-field, .dv-line)[data-field="${field}"]`).first()
	await viaMenu(page, value, field)
	return value
}
/** A tap on a value in a list row or a card opens its row; holding it opens the menu that edits it. */
async function viaMenu(page: Page, value: Locator, field: string) {
	// A menu or sheet that has just closed lets the page take a touch again a moment later.
	await expect(page.locator('body')).not.toHaveCSS('pointer-events', 'none')
	const at = await middleOf(value)
	const f = await finger(page)
	await f.down(at.x, at.y)
	await f.rest()
	await f.up()
	await page.getByTestId('menu-edit-property').tap()
	await page.getByTestId(`menu-edit-${field}`).tap()
}
/** Each of `targets` takes a finger: 44px tall at least, and as wide unless `narrow` says how wide. */
async function takesFinger(targets: Locator, narrow = TOUCH) {
	expect(await targets.count()).toBeGreaterThan(0)
	for (const target of await targets.all()) {
		const box = (await target.boundingBox())!
		expect(Math.round(box.height)).toBeGreaterThanOrEqual(TOUCH)
		expect(Math.round(box.width)).toBeGreaterThanOrEqual(narrow)
	}
}
const fontSize = async (field: Locator) => parseFloat(await field.evaluate((el) => getComputedStyle(el).fontSize))

for (const [place, open] of Object.entries(EDITORS)) {
	test(`a choice in ${place} is picked in a sheet: a tap picks one, Escape and a tap outside drop it, and focus goes back`, async ({ page }) => {
		const editor = page.getByTestId('editor-sheet')
		const value = await open(page, 'priority')
		await expect(editor).toHaveAttribute('data-phone-sheet', '')
		await expect(editor).toHaveAccessibleName('Priority')
		// The keyboard stays down until the find field is tapped, and the tap that opened it picked nothing.
		await expect(editor).toBeFocused()
		await page.waitForTimeout(500)
		await takesFinger(editor.getByRole('option'))
		await takesFinger(editor.getByRole('combobox'))
		expect(await fontSize(editor.getByRole('combobox'))).toBeGreaterThanOrEqual(16)
		const again = () => (place === 'a list row' || place === 'a board card' ? viaMenu(page, value, 'priority') : (place === 'a row page' ? page.getByTestId('page-prop-priority') : value).tap())
		const back = async () => {
			await expect(editor).toHaveCount(0)
			// The property's button on a page, else the view: never the page's first link, or nothing.
			await expect(page.locator(place === 'a row page' ? '[data-testid="page-prop-priority"]' : '.dv-table, .dv-list, .dv-board')).toBeFocused()
		}
		await page.keyboard.press('Escape')
		await back()
		await expect(value).toContainText('P1')
		await again()
		await expect(editor).toBeVisible()
		await page.touchscreen.tap(195, 12)
		await back()
		await expect(value).toContainText('P1')
		await again()
		await editor.getByRole('option', { name: 'P3' }).tap()
		await back()
		await expect(value).toContainText('P3')
	})
}

test('a row page’s values start under their labels at every phone width', async ({ page }) => {
	for (const width of [320, 375, 390, 402, 430, 440]) {
		await page.setViewportSize({ width, height: 844 })
		await views(page)
		await openRow(page).tap()
		const props = page.getByTestId('page-properties')
		await expect(props.locator('dt').first()).toBeVisible()
		const off = await props.evaluate((el) =>
			[...el.querySelectorAll('dt')].map((dt) => {
				const start = (e: Element) => e.getBoundingClientRect().left + parseFloat(getComputedStyle(e).paddingLeft)
				const value = dt.nextElementSibling!.querySelector('.parasol-fields-button, .parasol-fields-plain')
				return value ? Math.round(start(value) - dt.getBoundingClientRect().left) : 0
			}),
		)
		expect(off.filter((px) => Math.abs(px) > 1), `${width}px wide`).toEqual([])
	}
})

test('several choices in a sheet are kept by a tap outside, and leaving the find field keeps it open', async ({ page }) => {
	const cell = await EDITORS['a table cell'](page, 'lands')
	const editor = page.getByTestId('editor-sheet')
	await editor.getByRole('combobox').tap()
	await expect(editor.getByRole('combobox')).toBeFocused()
	// As the keyboard's Done does.
	await editor.getByRole('combobox').blur()
	await editor.getByRole('option', { name: 'Sources' }).tap()
	await expect(editor).toBeVisible()
	await page.touchscreen.tap(195, 12)
	await expect(editor).toHaveCount(0)
	await expect(cell).toContainText('Sources')
})

for (const size of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
	test(`a date at ${size.width}px is picked in a sheet: 44px days a seventh of it wide, and a typed day kept by a tap outside`, async ({ page }) => {
		await page.setViewportSize(size)
		const cell = await EDITORS['a table cell'](page, 'added')
		const editor = page.getByTestId('editor-sheet')
		await expect(editor).toHaveAttribute('data-phone-sheet', '')
		await expect(editor.locator('[data-bits-day]:focus')).toHaveCount(1)
		await page.waitForTimeout(500)
		const grid = (await editor.locator('table').boundingBox())!
		expect(grid.width).toBeGreaterThan(size.width - 48)
		await takesFinger(editor.getByTestId('date-day'), Math.floor(grid.width / 7))
		for (const id of ['date-prev', 'date-next', 'date-today', 'date-month', 'date-input-start']) await takesFinger(editor.getByTestId(id))
		const field = editor.getByTestId('date-input-start')
		expect(await fontSize(field)).toBeGreaterThanOrEqual(16)
		await page.keyboard.press('Escape')
		await expect(editor).toHaveCount(0)
		await cell.tap()
		await field.tap()
		await field.fill('Nov 12, 2026')
		await page.touchscreen.tap(size.width / 2, 8)
		await expect(editor).toHaveCount(0)
		await expect(cell).toContainText('Nov 12, 2026')
	})
}

test('a keyboard over the page leaves an editor’s options in reach', async ({ page }) => {
	await fakeKeyboard(page)
	await page.setViewportSize({ width: 320, height: 568 })
	await EDITORS['a table cell'](page, 'status')
	const editor = page.getByTestId('editor-sheet')
	await editor.getByRole('combobox').tap()
	const keys = 260
	await page.evaluate((keys) => (window as unknown as { keyboardUp(px: number): void }).keyboardUp(keys), keys)
	const free = 568 - keys
	await expect.poll(async () => { const box = (await editor.boundingBox())!; return box.y + box.height }).toBeLessThanOrEqual(free)
	const last = editor.getByRole('option').last()
	await last.scrollIntoViewIfNeeded()
	for (const target of [last, editor.getByRole('combobox')]) {
		const box = (await target.boundingBox())!
		expect(box.y).toBeGreaterThanOrEqual(0)
		expect(box.y + box.height).toBeLessThanOrEqual(free)
	}
	await last.tap()
	await expect(editor).toHaveCount(0)
})

test('every sheet stays over a keyboard that lies over the page', async ({ page }) => {
	await fakeKeyboard(page)
	for (const { part, opener: sel } of SHEETS) {
		await page.goto(`/#/solo/part:${part}`)
		await page.reload()
		await opener(page, sel).tap()
		await expect(sheet(page)).toBeVisible()
		await page.evaluate(() => (window as unknown as { keyboardUp(px: number): void }).keyboardUp(300))
		const { height } = page.viewportSize()!
		await expect.poll(async () => { const box = (await sheet(page).boundingBox())!; return box.y + box.height }, part).toBeLessThanOrEqual(height - 300)
	}
})

test('on a tablet the tap that opens a choice doesn’t also pick what lands under the finger', async ({ page }) => {
	await page.setViewportSize({ width: 820, height: 1180 })
	const cell = await EDITORS['a table cell'](page, 'status')
	const editor = page.getByTestId('choice-editor')
	await expect(editor).toBeVisible()
	await page.waitForTimeout(400)
	await expect(editor).toBeVisible()
	await expect(page.locator('[data-phone-sheet]')).toHaveCount(0)
	await takesFinger(editor.getByRole('option'))
	await editor.getByRole('option', { name: 'Building' }).tap()
	await expect(cell).toContainText('Building')
})

/** How far down the screen `selector` is in each frame it is drawn in, from now until it has rested. */
async function frames(page: Page, selector: string, act: () => Promise<void>, side: 'top' | 'left' = 'top') {
	await page.evaluate(
		({ selector, side }) => {
			const seen: number[] = []
			;(window as unknown as { __seen: number[] }).__seen = seen
			const look = () => {
				const el = [...document.querySelectorAll(selector)].at(-1)
				if (el) seen.push(Math.round(el.getBoundingClientRect()[side]))
				if (seen.length < 400) requestAnimationFrame(look)
			}
			look()
		},
		{ selector, side },
	)
	await act()
	await page.waitForTimeout(900)
	return page.evaluate(() => (window as unknown as { __seen: number[] }).__seen)
}

const SHEETS = [
	{ name: 'a menu', part: 'dropdownmenu', opener: '[data-slot="dropdown-menu-trigger"]', key: 'Enter' },
	{ name: 'a Select', part: 'select', opener: '[data-slot="select-trigger"]', key: 'Enter' },
	{ name: 'a Combobox', part: 'combobox', opener: '[aria-haspopup]', key: 'Enter' },
	{ name: 'a popover', part: 'popover', opener: '[aria-haspopup]', key: 'Enter' },
]
const sheet = (page: Page) => page.locator('[data-phone-sheet]').last()
const opener = (page: Page, sel: string) => page.locator(`[data-testid="solo"] ${sel}`).first()

for (const width of PHONE_WIDTHS) {
	test.describe(`${width}px wide`, () => {
		test.use({ viewport: { width, height: 700 } })

		for (const { name, part, opener: sel } of SHEETS) {
			test(`${name} comes up from the bottom as a sheet, and a tap beside it only closes it`, async ({ page }) => {
				await page.goto(`/#/solo/part:${part}`)
				const tops = await frames(page, '[data-phone-sheet]', () => opener(page, sel).tap())
				expect(new Set(tops).size, `it slides: ${tops.join(' ')}`).toBeGreaterThan(4)
				expect(tops[0]).toBeGreaterThan(tops.at(-1)! + 40)
				const { width, height } = page.viewportSize()!
				const box = (await sheet(page).boundingBox())!
				expect(box.width).toBeGreaterThan(width - 24)
				expect(box.y + box.height).toBeGreaterThan(height - 16)
				expect(box.y + box.height).toBeLessThanOrEqual(height)
				// On its own opener: the tap closes the sheet and doesn't open it again.
				const at = await middleOf(opener(page, sel))
				await page.touchscreen.tap(at.x, at.y)
				await expect(page.locator('[data-phone-sheet]')).toHaveCount(0)
				await page.waitForTimeout(300)
				await expect(page.locator('[data-phone-sheet]')).toHaveCount(0)
			})
		}

		test('with reduced motion a sheet is in its place from its first frame', async ({ page }) => {
			await page.emulateMedia({ reducedMotion: 'reduce' })
			for (const { part, opener: sel } of SHEETS) {
				await page.goto(`/#/solo/part:${part}`)
				const tops = await frames(page, '[data-phone-sheet]', () => opener(page, sel).tap())
				expect([...new Set(tops)], part).toHaveLength(1)
			}
		})

		test('a sheet dragged down closes, and one dragged a little goes back', async ({ page }) => {
			await page.goto('/#/solo/part:dropdownmenu')
			await opener(page, '[data-slot="dropdown-menu-trigger"]').tap()
			await page.waitForTimeout(500)
			const top = (await sheet(page).boundingBox())!.y
			for (const { by, closes } of [{ by: 30, closes: false }, { by: 220, closes: true }]) {
				const hand = await finger(page)
				await hand.down(190, top + 40)
				await hand.move(190, top + 40 + by, 14)
				await hand.rest(200)
				await hand.up()
				if (closes) await expect(page.locator('[data-phone-sheet]')).toHaveCount(0)
				else await expect.poll(async () => Math.round((await sheet(page).boundingBox())!.y)).toBe(Math.round(top))
			}
			await expect(page.getByText('Last action: nothing yet')).toBeVisible()
		})
	})
}

test('a submenu is a page over its menu, with Back by touch and by key, and a tap beside it closes both', async ({ page }) => {
	await page.goto('/#/solo/part:dropdownmenu')
	const row = page.getByRole('menuitem', { name: 'Speaker names' })
	const back = page.getByRole('menuitem', { name: 'Back' })
	const open = async () => {
		await page.getByRole('button', { name: 'Caption options' }).tap()
		await row.tap()
		await expect(back).toBeVisible()
	}
	await open()
	await expect(sheet(page).locator('[data-slot="phone-sheet-title"]')).toHaveText('Speaker names')
	await page.waitForTimeout(500)
	const [menu, sub] = await Promise.all([page.locator('[data-phone-sheet]').first().boundingBox(), sheet(page).boundingBox()])
	expect(sub!.y).toBeLessThanOrEqual(menu!.y + 1)
	await back.tap()
	await expect(back).toBeHidden()
	await expect(row).toBeVisible()
	await expect(row).toBeFocused()
	await page.keyboard.press('Enter')
	await expect(back).toBeVisible()
	await page.keyboard.press('ArrowLeft')
	await expect(back).toBeHidden()
	await expect(row).toBeFocused()
	await page.keyboard.press('Escape')
	await expect(page.getByRole('menu')).toHaveCount(0)
	await open()
	await page.waitForTimeout(500)
	await page.touchscreen.tap(200, 300)
	await expect(page.getByRole('menu')).toHaveCount(0)
})

for (const width of [420, 640]) {
	test.describe(`a ${width}px window with a mouse`, () => {
		test.use({ isMobile: false, hasTouch: false, viewport: { width, height: 800 } })

		test('opens the same sheets, by pointer and by key', async ({ page }) => {
			for (const { part, opener: sel, key } of SHEETS) {
				await page.goto(`/#/solo/part:${part}`)
				await opener(page, sel).click()
				await expect(sheet(page), part).toBeVisible()
				await page.waitForTimeout(400)
				await expect(sheet(page), `${part} stays open after the click`).toBeVisible()
				await page.keyboard.press('Escape')
				await expect(page.locator('[data-phone-sheet]'), part).toHaveCount(0)
				await expect(opener(page, sel), part).toBeFocused()
				await page.keyboard.press(key)
				await expect(sheet(page), part).toBeVisible()
				await page.keyboard.press('Escape')
				await expect(page.locator('[data-phone-sheet]'), part).toHaveCount(0)
			}
		})

		test('a Select’s row is picked with a click, and with the arrows and Enter', async ({ page }) => {
			await page.goto('/#/solo/part:select')
			const trigger = opener(page, '[data-slot="select-trigger"]')
			await trigger.click()
			await page.getByRole('option', { name: 'Done' }).click()
			await expect(trigger).toHaveText('Done')
			await trigger.press('Enter')
			await page.keyboard.press('ArrowUp')
			await page.keyboard.press('Enter')
			await expect(trigger).toHaveText('In review')
		})

		test('a submenu waits for a click, and keeps its keys in view', async ({ page }) => {
			await page.goto('/#/solo/part:dropdownmenu')
			await page.getByRole('button', { name: 'Caption options' }).click()
			const row = page.getByRole('menuitem', { name: 'Speaker names' })
			const back = page.getByRole('menuitem', { name: 'Back' })
			await page.waitForTimeout(400)
			await row.hover()
			await page.waitForTimeout(700)
			await expect(back).toHaveCount(0)
			await row.click()
			await expect(back).toBeVisible()
			await page.waitForTimeout(400)
			await page.getByRole('menuitemradio', { name: 'Off' }).click()
			await expect(page.getByRole('menu')).toHaveCount(0)
		})

		test('a block keeps its grip, and a picture its bar', async ({ page }) => {
			await page.goto('/#/solo/part:pictureview')
			const picture = page.locator('.ProseMirror .ref-picture-frame').first()
			await picture.hover()
			await expect(page.locator('[data-picture-bar]').first()).toHaveCSS('opacity', '1')
			expect((await page.locator('[data-picture-bar]').first().boundingBox())!.width).toBeGreaterThan(20)
			const grip = page.locator('.pm-grip:not([hidden])')
			await expect(grip).toHaveCSS('opacity', '1')
			await grip.click()
			await expect(page.getByTestId('block-menu')).toBeVisible()
			await expect(page.getByTestId('block-menu').locator('[data-slot="dropdown-menu-shortcut"], [data-slot="context-menu-shortcut"]').first()).toBeVisible()
		})
	})
}

test('at a desktop width nothing is a sheet', async ({ browser, baseURL }) => {
	const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 800 } })
	const page = await context.newPage()
	for (const { part, opener: sel } of SHEETS) {
		await page.goto(`/#/solo/part:${part}`)
		await opener(page, sel).click()
		await expect(page.locator('[data-bits-floating-content-wrapper]').first(), part).toBeVisible()
		await expect(page.locator('[data-phone-sheet], [data-phone-sheet-room], [data-slot="phone-sheet-head"]'), part).toHaveCount(0)
	}
	await context.close()
})

/** The catalog's Settings, on its list. */
async function settings(page: Page) {
	await page.goto('/#/all')
	const row = page.locator('[data-settings-page-row="appearance"]')
	await expect(async () => {
		await page.keyboard.press('ControlOrMeta+Comma')
		await expect(row).toBeVisible({ timeout: 1500 })
	}).toPass()
	return row
}

for (const width of PHONE_WIDTHS) {
	test.describe(`${width}px wide`, () => {
		test.use({ viewport: { width, height: 700 } })

		test('Settings is a screen with Back, and its pages slide over its list', async ({ page }) => {
			const row = await settings(page)
			const dialog = page.locator('.parasol-settings-dialog')
			await expect(dialog.getByRole('button', { name: 'Close Settings' })).toBeVisible()
			await expect(dialog).not.toContainText('esc')
			await expect.poll(async () => dialog.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize()! })
			expect(Math.round((await row.boundingBox())!.height)).toBeGreaterThanOrEqual(TOUCH)
			expect(Math.round((await dialog.locator('.parasol-search').boundingBox())!.height)).toBeGreaterThanOrEqual(TOUCH)

			const lefts = await frames(page, '.parasol-settings-page', () => row.tap(), 'left')
			expect(new Set(lefts).size, `the page slides: ${lefts.join(' ')}`).toBeGreaterThan(4)
			expect(lefts.at(-1)).toBe(0)
			const back = dialog.getByRole('button', { name: 'Back to Settings' })
			await expect(back).toBeFocused()
			await expect(dialog).not.toContainText('esc')
			// The list is still drawn under the page, and out of reach.
			await expect(row).toHaveCount(1)
			expect((await tabsInto(page, '.parasol-settings-list')).away).toBe(false)

			const out = await frames(page, '.parasol-settings-page', () => back.tap(), 'left')
			expect(new Set(out).size, `and away: ${out.join(' ')}`).toBeGreaterThan(4)
			await expect(row).toBeFocused()
			await page.keyboard.press('Enter')
			await expect(back).toBeVisible()
			await page.keyboard.press('Escape')
			await expect(back).toHaveCount(0)
			await dialog.getByRole('button', { name: 'Close Settings' }).tap()
			await expect(dialog).toHaveCount(0)
		})

		test('with reduced motion a settings page takes no time to come', async ({ page }) => {
			await page.emulateMedia({ reducedMotion: 'reduce' })
			const row = await settings(page)
			const lefts = await frames(page, '.parasol-settings-page', () => row.tap(), 'left')
			expect([...new Set(lefts)]).toEqual([0])
		})

		test('a setting’s description runs under its name and control, and a page of them is centered', async ({ page }) => {
			await (await settings(page)).tap()
			await page.waitForTimeout(500)
			const seen = await page.locator('.parasol-settings-page').evaluate((el) => {
				const column = el.querySelector('.parasol-settings-column')!.getBoundingClientRect()
				return {
					left: column.left,
					right: innerWidth - column.right,
					rows: [...el.querySelectorAll('.parasol-setting')].flatMap((row) => {
						const at = (s: string) => row.querySelector(s)?.getBoundingClientRect()
						const [name, control, text] = [at('.parasol-setting-label'), at('.parasol-setting-control'), at('.parasol-setting-description')]
						if (!name || !control || !text?.height) return []
						const box = row.getBoundingClientRect()
						return [{ wide: text.width / box.width, gap: text.top - Math.max(name.bottom, control.bottom), beside: control.top < name.bottom && control.left >= name.left }]
					}),
				}
			})
			expect(Math.abs(seen.left - seen.right)).toBeLessThanOrEqual(1)
			expect(seen.rows.length).toBeGreaterThan(3)
			for (const row of seen.rows) {
				expect(row.wide).toBeGreaterThan(0.85)
				expect(row.gap).toBeGreaterThanOrEqual(8)
				expect(row.beside).toBe(true)
			}
			// Drawn 36px tall, and pressed anywhere in 44.
			const theme = page.getByTestId('appearance-theme')
			const box = (await theme.boundingBox())!
			expect(Math.round(box.height)).toBe(36)
			expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.dataset.testid, { x: box.x + box.width / 2, y: box.y - 3 })).toBe('appearance-theme')
		})

		test('Appearance’s Theme opens the Theme screen: a pick stays, and Back goes back to Settings', async ({ page }) => {
			await (await settings(page)).tap()
			const theme = page.getByTestId('appearance-theme')
			await theme.tap()
			const screen = page.getByRole('dialog', { name: 'Theme' })
			await expect.poll(async () => screen.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize()! })
			await screen.getByRole('option', { name: 'Sepia' }).tap()
			await expect(theme).toHaveAccessibleName('Theme: Sepia')
			await page.waitForTimeout(500)
			await expect(screen).toBeVisible()
			await screen.getByRole('button', { name: 'Back' }).tap()
			await expect(screen).toHaveCount(0)
			await expect(page.locator('.parasol-settings-page')).toBeVisible()
		})
	})
}

/** PictureView's example with the page scrolled to its start: a paragraph, a picture, a paragraph, a picture. */
async function pictures(page: Page) {
	await page.goto('/#/solo/part:pictureview')
	const picture = page.locator('.ProseMirror .ref-picture img').first()
	await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
	return { picture, menu: page.getByTestId('block-menu') }
}
/** What each block of the page is, in order. */
const kinds = (page: Page) => page.locator('.ProseMirror').evaluate((el) => [...el.children].map((c) => (c.matches('.ref-picture') || c.querySelector('.ref-picture') ? 'picture' : c.textContent!.slice(0, 6))))

test('a picture has no grip and no bar in a finger’s way; held, it opens its menu with the bar’s rows', async ({ page }) => {
	const { picture, menu } = await pictures(page)
	const bar = page.locator('[data-picture-bar]').first()
	expect((await bar.boundingBox())!.width).toBeLessThanOrEqual(1)
	// Still there for a screen reader.
	expect(await readOut(page, '[data-picture-bar]')).toBeGreaterThan(1)
	const at = await middleOf(picture)
	const hand = await finger(page)
	await hand.down(at.x, at.y + 30)
	await hand.rest(800)
	await hand.up()
	await expect(menu).toBeVisible()
	await page.waitForTimeout(500)
	await expect(menu, 'the finger lifting does nothing in it').toBeVisible()
	for (const name of ['View', 'Add caption', 'Edit alt text', 'Resize', 'Download', 'Duplicate', 'Move down', 'Delete']) await expect(menu.getByRole('menuitem', { name, exact: true })).toBeVisible()
	await expect(page.getByTestId('keyboard-toolbar'), 'and no keyboard').toHaveCount(0)
	await menu.getByRole('menuitem', { name: 'Resize' }).tap()
	await expect(page.locator('.ref-picture.is-selected .ref-resize').first()).toHaveCSS('opacity', '1')
	const handle = await middleOf(page.locator('.ref-picture.is-selected .ref-resize-right'))
	const pull = await finger(page)
	await pull.down(handle.x, handle.y)
	await pull.move(handle.x - 60, handle.y)
	await pull.up()
	await expect(page.getByLabel('Markdown')).toContainText('width=')
})

test('a block held, then dragged, moves: a picture, and a line of text', async ({ page }) => {
	const { picture, menu } = await pictures(page)
	const before = await kinds(page)
	for (const what of [picture, page.locator('.ProseMirror > p').first()]) {
		await page.reload()
		await pictures(page)
		const at = await middleOf(what)
		const below = (await page.locator('.ProseMirror > p').nth(1).boundingBox())!
		const hand = await finger(page)
		await hand.down(at.x, at.y)
		await hand.rest(420)
		await hand.move(at.x, below.y + below.height - 2, 20)
		await hand.up()
		await expect.poll(() => kinds(page)).not.toEqual(before)
		expect((await kinds(page)).toSorted()).toEqual(before.toSorted())
		await expect(menu).toHaveCount(0)
		await expect(page.locator('.ProseMirror')).toHaveAttribute('contenteditable', 'true')
	}
})

test('a text block’s menu opens from the keyboard toolbar, and a picture’s own rows from the keyboard', async ({ page }) => {
	const { menu } = await pictures(page)
	await page.locator('.ProseMirror > p').first().tap()
	await expect(page.locator('.pm-grip')).toHaveCSS('opacity', '0')
	await page.getByRole('toolbar', { name: 'Editing tools' }).getByRole('button', { name: 'Block options' }).tap()
	await expect(menu).toBeVisible()
	await page.waitForTimeout(500)
	await menu.getByRole('menuitem', { name: 'Duplicate' }).tap()
	await expect.poll(async () => (await kinds(page)).slice(0, 2)).toEqual(['Images', 'Images'])
	await expect(page.locator('.ProseMirror')).toBeFocused()
	// A keyboard beside the phone: down to the picture, and its menu.
	await page.keyboard.press('ControlOrMeta+z')
	await page.keyboard.press('End')
	for (let i = 0; i < 4 && !(await page.locator('.ref-picture.is-selected').count()); i++) await page.keyboard.press('ArrowDown')
	await expect(page.locator('.ref-picture.is-selected')).toHaveCount(1)
	await page.keyboard.press('ControlOrMeta+/')
	await expect(menu.getByRole('menuitem', { name: 'View' })).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(page.locator('.ProseMirror')).toBeFocused()
})

test('Block options by key: Esc goes back to its button, and a row to the text', async ({ page }) => {
	await page.goto('/#/solo/part:keyboardtoolbar')
	const button = page.getByRole('button', { name: 'Block options' })
	const menu = page.getByTestId('block-menu')
	await button.focus()
	await page.keyboard.press('Enter')
	await expect(menu).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(menu).toHaveCount(0)
	await expect(button).toBeFocused()
	await page.keyboard.press('Enter')
	await menu.getByRole('menuitem', { name: 'Duplicate' }).press('Enter')
	await expect(menu).toHaveCount(0)
	await expect(page.locator('.ProseMirror')).toBeFocused()
})

test('a tap on a picture views it, with no keyboard; a shell’s own viewer takes it instead', async ({ page }) => {
	await page.addInitScript(() => performance.setResourceTimingBufferSize(100000))
	const { picture } = await pictures(page)
	await picture.tap()
	const box = page.locator('.media-lightbox')
	await expect(box).toBeVisible()
	await expect(page.locator('.ProseMirror')).not.toBeFocused()
	await box.getByRole('button', { name: 'Close' }).tap()
	await expect(box).toBeHidden()
	await page.evaluate(async () => {
		const at = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/picture/actions.ts'))!
		const { setPictureHost } = await import(/* @vite-ignore */ at)
		const seen = window as unknown as { __viewed: string }
		setPictureHost({ copy: async () => true, share: async () => true, view: (img: HTMLImageElement) => void (seen.__viewed = img.alt) })
	})
	await picture.tap()
	await expect.poll(() => page.evaluate(() => (window as unknown as { __viewed?: string }).__viewed)).toBe('A red boat in a harbor')
	await expect(box).toBeHidden()
})

test('the lightbox pinches to zoom, and a swipe down closes it', async ({ page }) => {
	const { picture } = await pictures(page)
	const box = page.locator('.media-lightbox')
	const image = box.locator('.media-lightbox-image')
	const open = async () => {
		await picture.tap()
		await expect(box).toBeVisible()
		await page.waitForTimeout(500)
		return (await image.boundingBox())!
	}
	const fit = await open()
	const mid = { x: fit.x + fit.width / 2, y: fit.y + fit.height / 2 }
	const cdp = await page.context().newCDPSession(page)
	const pinch = (type: 'touchStart' | 'touchMove', gap: number) =>
		cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x: mid.x - gap / 2, y: mid.y, id: 1 }, { x: mid.x + gap / 2, y: mid.y, id: 2 }] })
	await pinch('touchStart', 80)
	for (let gap = 80; gap <= 200; gap += 10) await pinch('touchMove', gap)
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
	await cdp.detach()
	await expect.poll(async () => (await image.boundingBox())!.width / fit.width).toBeGreaterThan(2.3)
	const big = (await image.boundingBox())!
	expect(Math.abs(big.x + big.width / 2 - mid.x), 'about the fingers').toBeLessThan(6)
	// Zoomed in, a finger drags the picture and doesn't close it.
	const swipe = async (by: number, wait = 0) => {
		const hand = await finger(page)
		await hand.down(mid.x, mid.y)
		await hand.move(mid.x, mid.y + by, 12)
		if (wait) await hand.rest(wait)
		await hand.up()
	}
	await swipe(200)
	await page.waitForTimeout(400)
	await expect(box).toBeVisible()
	await box.getByRole('button', { name: 'Close' }).tap()
	await expect(box).toBeHidden()

	await open()
	await swipe(40, 250)
	await expect.poll(async () => Math.round((await image.boundingBox())!.y)).toBe(Math.round(fit.y))
	await expect(box).toBeVisible()
	await swipe(200)
	await expect(box).toBeHidden()

	await page.emulateMedia({ reducedMotion: 'reduce' })
	await open()
	await swipe(200)
	await expect(box).toBeHidden()
})

test('the lightbox keeps clear of a phone’s status bar and home bar', async ({ page }) => {
	const { picture } = await pictures(page)
	const cdp = await page.context().newCDPSession(page)
	await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } })
	await picture.tap()
	const box = page.locator('.media-lightbox')
	await expect(box).toBeVisible()
	await page.waitForTimeout(500)
	expect((await box.getByRole('button', { name: 'Close' }).boundingBox())!.y).toBeGreaterThanOrEqual(59)
	const bar = (await box.locator('.media-lightbox-toolbar').boundingBox())!
	expect(bar.y + bar.height).toBeLessThanOrEqual(page.viewportSize()!.height - 34)
})

/** Keeps the code in `file` from the page (it loads apart, only for a finger) until `arrive`. */
async function late(page: Page, file: RegExp) {
	let arrive!: () => void
	const wanted = new Promise<void>((done) => (arrive = done))
	let asked = false
	await page.route(file, async (route) => {
		asked = true
		await wanted
		await route.continue()
	})
	return { arrive, asked: () => expect.poll(() => asked, 'the page fetches it on its own once idle').toBe(true) }
}

test('a hold, and a held drag, that start before the code for them is in still work', async ({ page }) => {
	const code = await late(page, /\/touch-hold\.ts/)
	const { picture, menu } = await pictures(page)
	await code.asked()
	const before = await kinds(page)
	const at = await middleOf(picture)
	const hand = await finger(page)
	await hand.down(at.x, at.y + 30)
	await hand.rest(500)
	await hand.up()
	await page.waitForTimeout(300)
	await expect(menu).toHaveCount(0)
	await expect(page.locator('[data-lightbox], [role="dialog"]'), 'a hold is no tap: the picture isn’t opened').toHaveCount(0)
	code.arrive()
	await expect(menu).toBeVisible()

	const again = await late(page, /\/touch-hold\.ts/)
	await page.reload()
	await pictures(page)
	await again.asked()
	const below = (await page.locator('.ProseMirror > p').nth(1).boundingBox())!
	const from = await middleOf(page.locator('.ProseMirror > p').first())
	const drag = await finger(page)
	await drag.down(from.x, from.y)
	await drag.rest(420)
	await drag.move(from.x, below.y + below.height - 2, 20)
	again.arrive()
	await expect(page.locator('.pm-held')).toHaveCount(1)
	await drag.up()
	await expect.poll(() => kinds(page)).not.toEqual(before)
	expect((await kinds(page)).toSorted()).toEqual(before.toSorted())
})

test('a sheet dragged down before the code for it is in closes once it is', async ({ page }) => {
	const code = await late(page, /\/phone-sheet-drag\.ts/)
	await page.goto('/#/solo/part:dropdownmenu')
	await opener(page, '[data-slot="dropdown-menu-trigger"]').tap()
	await page.waitForTimeout(500)
	await code.asked()
	const top = (await sheet(page).boundingBox())!.y
	const hand = await finger(page)
	await hand.down(190, top + 40)
	await hand.move(190, top + 260, 14)
	await hand.up()
	await expect(page.locator('[data-phone-sheet]')).toHaveCount(1)
	code.arrive()
	await expect(page.locator('[data-phone-sheet]')).toHaveCount(0)
	await expect(page.getByText('Last action: nothing yet')).toBeVisible()
})

test('the keyboard toolbar comes when its code does, and the text keeps focus', async ({ page }) => {
	const code = await late(page, /\/touch-tools\.ts/)
	await pictures(page)
	await code.asked()
	await page.locator('.ProseMirror > p').first().tap()
	await expect(page.locator('.ProseMirror')).toBeFocused()
	const bar = page.getByRole('toolbar', { name: 'Editing tools' })
	await expect(bar).toHaveCount(0)
	code.arrive()
	await expect(bar).toBeVisible()
	await expect(page.locator('.ProseMirror')).toBeFocused()
})

test.describe('with a mouse', () => {
	test.use({ isMobile: false, hasTouch: false, viewport: { width: 1280, height: 800 } })
	test('the code only a finger needs isn’t fetched', async ({ page }) => {
		const fetched: string[] = []
		page.on('request', (r) => /\/(touch-hold|phone-sheet-drag|touch-tools)\.ts/.test(r.url()) && fetched.push(r.url()))
		await pictures(page)
		await page.locator('.ProseMirror > p').first().click()
		await page.waitForTimeout(1500)
		expect(fetched).toEqual([])
	})
})

/**
 * The controls inside `within` a finger can't hit in 44px, by box or by hit area: how far from its middle
 * a press still lands on it, so one that a neighbor covers counts as short.
 */
async function short(page: Page, within: string) {
	return page.evaluate(
		({ within, TOUCH }) =>
			[...document.querySelectorAll<HTMLElement>(`:is(${within}) :is(button, a[href], [role="button"], [role="tab"], input)`)]
				.filter((el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest('[inert], [aria-hidden="true"], :disabled'))
				.flatMap((el) => {
					el.scrollIntoView({ block: 'center' })
					const box = el.getBoundingClientRect()
					const [x, y] = [box.left + box.width / 2, box.top + box.height / 2]
					if (box.width < 2 || x < 0 || x > innerWidth || y < 0 || y > innerHeight) return []
					const on = (dx: number, dy: number) => {
						const hit = document.elementFromPoint(x + dx, y + dy)
						return !!hit && (el.contains(hit) || !!hit.closest('label')?.contains(el))
					}
					const reach = (dx: number, dy: number) => {
						let n = 0
						while (n < TOUCH && on(dx * (n + 1), dy * (n + 1))) n++
						return n
					}
					const wide = reach(-1, 0) + reach(1, 0) + 1
					const tall = reach(0, -1) + reach(0, 1) + 1
					return wide < TOUCH - 1 || tall < TOUCH - 1 ? [`${el.getAttribute('aria-label') || el.textContent?.trim() || el.tagName}: ${wide}×${tall}`] : []
				}),
		{ within, TOUCH },
	)
}

test('every button in a toolbar, the sidebar and a page’s bar takes a 44px touch, clear of its neighbors', async ({ page }) => {
	await views(page)
	expect(await short(page, '.dv-toolbar')).toEqual([])
	await openRow(page).tap()
	await expect(page.getByTestId('page-close')).toBeVisible()
	await page.waitForTimeout(500)
	expect(await short(page, '.dv-page-bar, .dv-page header')).toEqual([])
	// DesktopShell's narrow stack: home's rows, a folder's ⋯ and a section's +.
	await page.goto('/#/solo/part:sidebar')
	await expect(page.locator('.parasol-sidebar').first()).toBeVisible()
	expect(await short(page, '.parasol-sidebar')).toEqual([])
	// The drawer.
	await page.goto('/#/all')
	await page.getByRole('button', { name: /sidebar|menu/i }).first().tap()
	await expect(page.locator('.parasol-sidebar-item').first()).toBeVisible()
	await page.waitForTimeout(500)
	expect(await short(page, '.parasol-sidebar-drawer, [role="dialog"]')).toEqual([])
})

/** The text fields on the page whose text is under 16px, which iOS zooms the page into on focus: name and size. */
const smallFields = (page: Page) =>
	page.evaluate(() =>
		[...document.querySelectorAll<HTMLElement>('input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="color"], [type="hidden"]), textarea, [contenteditable="true"]')]
			.filter((el) => el.checkVisibility({ visibilityProperty: true }) && parseFloat(getComputedStyle(el).fontSize) < 16)
			.map((el) => `${el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.tagName}: ${getComputedStyle(el).fontSize}`),
	)

test('a kit text field’s text is at least 16px', async ({ page }) => {
	for (const part of ['input', 'textarea', 'numberfield', 'timefield', 'numberrange', 'xypad', 'searchfield', 'inlineedit', 'markdownsource', 'chatcomposer', 'fieldkinds', 'app-css']) {
		await page.goto(`/#/solo/part:${part}`)
		await expect(page.locator(`[data-entry="part:${part}"]`)).toBeVisible()
		// Its fields that are text until they're pressed.
		if (part === 'inlineedit') await page.getByRole('button', { name: 'Rename' }).tap()
		expect(await smallFields(page), part).toEqual([])
	}
})

test('text typed in a view’s rows and its settings is at least 16px', async ({ page }) => {
	await views(page)
	// A table's cell, open for typing.
	const cell = firstCell(page)
	const box = (await cell.boundingBox())!
	await page.touchscreen.tap(box.x + 12, box.y + box.height / 2)
	await page.touchscreen.tap(box.x + 12, box.y + box.height / 2)
	await expect(cell.locator(':is(input, textarea, [contenteditable="true"])')).toHaveCount(1)
	expect(await smallFields(page)).toEqual([])
	await page.keyboard.press('Escape')
	// The view's name and the search for a property.
	await page.getByTestId('settings-toggle').tap()
	await expect(page.getByTestId('settings-name')).toBeVisible()
	expect(await smallFields(page)).toEqual([])
	await page.getByTestId('settings-fields').tap()
	await expect(page.getByTestId('fields-panel')).toBeVisible()
	expect(await smallFields(page)).toEqual([])
	await page.getByTestId('settings-close').tap()
	// A new row's title, typed in the list.
	await page.getByTestId('view-options').tap()
	await page.getByRole('menuitemradio', { name: 'Feature list' }).tap()
	await page.getByTestId('list-new').first().tap()
	await expect(page.locator('[data-testid="list"] :is(input, textarea, [contenteditable="true"])').first()).toBeVisible()
	expect(await smallFields(page)).toEqual([])
})

/** The kit's controls that sit side by side, and the box they are in. */
const CONTROLS: [part: string, within: string][] = [
	['button', 'body'],
	['splitbutton', 'body'],
	['select', 'body'],
	['segmentedcontrol', '.parasol-seg'],
	['settingrow', 'body'],
	['chatactions', 'body'],
	['chatcomposer', 'body'],
	['groupheader', 'body'],
]

test('the kit’s controls take a 44px touch, clear of their neighbors, on a phone upright and on its side', async ({ page }) => {
	for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
		await page.setViewportSize(size)
		for (const [part, within] of CONTROLS) {
			await page.goto(`/#/solo/part:${part}`)
			await expect(page.locator(`[data-entry="part:${part}"]`)).toBeVisible()
			expect(await short(page, within), `${part} at ${size.width}px`).toEqual([])
		}
	}
})

test('a view’s settings, its properties and a toast’s buttons take a 44px touch', async ({ page }) => {
	await views(page)
	await page.getByTestId('settings-toggle').tap()
	await expect(page.getByTestId('settings-name')).toBeVisible()
	expect(await short(page, '.dv-settings-rows')).toEqual([])
	await page.getByTestId('settings-fields').tap()
	await expect(page.getByTestId('fields-panel')).toBeVisible()
	expect(await short(page, '[data-testid="fields-panel"]')).toEqual([])
	await page.goto('/#/solo/part:toaster')
	await page.getByRole('button', { name: 'With Undo' }).tap()
	const undo = page.locator('.parasol-toast').getByRole('button', { name: 'Undo' })
	await expect(undo).toBeVisible()
	await expect(async () => expect(await short(page, '.parasol-toast')).toEqual([])).toPass()
})

test('on a phone on its side a sidebar’s footer scrolls with its list', async ({ page }) => {
	await page.setViewportSize({ width: 844, height: 390 })
	await page.goto('/#/solo/part:sidebar')
	const sidebar = page.locator('.parasol-sidebar').first()
	await expect(sidebar).toBeVisible()
	const at = await sidebar.evaluate((el) => {
		el.style.height = '240px'
		const body = el.querySelector<HTMLElement>('.parasol-sidebar-body')!
		return { scrolls: el.scrollHeight > el.clientHeight, whole: body.scrollHeight <= body.clientHeight + 1 }
	})
	expect(at).toEqual({ scrolls: true, whole: true })
})

// The view toolbar's sweep (toolbar.spec.ts) under a finger, where every control is 44px.
test('Back starts on the text’s edge in every kind of bar, its 44px target out past it', async ({ page }) => {
	// Where the chevron starts from the bar's edge: 16px, the text's edge, so it stays put as screens come and go.
	const at = (back: Locator) =>
		back.evaluate((button) => {
			const bar = button.closest('[data-stack-bar]')!.getBoundingClientRect()
			const box = button.getBoundingClientRect()
			return { chevron: Math.round(button.querySelector('svg path')!.getBoundingClientRect().left - bar.left), width: box.width, inside: box.left >= bar.left }
		})
	const placed = async (back: Locator) => {
		await expect(back).toBeInViewport()
		await expect(async () => expect(await at(back)).toEqual({ chevron: 16, width: TOUCH, inside: true })).toPass()
	}
	// A row's page.
	await views(page)
	await openRow(page).tap()
	await placed(page.getByTestId('page-close'))
	// A list's header.
	await page.goto('/#/solo/part:sidebar')
	await page.locator('.parasol-sidebar').getByRole('button', { name: 'Archive' }).first().tap()
	await placed(page.locator('.parasol-list-header [data-stack-back]'))
	// A page's header, whose own padding is the wider bar gutter.
	await page.goto('/#/solo/part:desktopshell')
	await page.locator('.parasol-sidebar').getByRole('button', { name: 'Files' }).first().tap()
	await placed(page.locator('.parasol-page-header [data-stack-back]'))
})

test('no scroller keeps room for a scrollbar: a page’s cover reaches both edges, its text and a list’s rows have equal sides', async ({ page }) => {
	const kept = () =>
		page.evaluate(() =>
			[...document.querySelectorAll<HTMLElement>('*')]
				.filter((el) => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.checkVisibility() && el.offsetWidth - el.clientWidth > 2)
				.map((el) => el.className),
		)
	/** The room at the start and end of `inner` in `outer`. */
	const sides = (inner: Locator, outer: string) =>
		inner.evaluate((el, outer) => {
			const [a, b] = [el.getBoundingClientRect(), el.closest(outer)!.getBoundingClientRect()]
			return [Math.round(a.left - b.left), Math.round(b.right - a.right)]
		}, outer)
	await views(page)
	await openRow(page).tap()
	await expect(page.locator('.dv-inner').last()).toBeVisible()
	expect(await kept()).toEqual([])
	const [start, end] = await sides(page.locator('.dv-title-field').last(), '.dv-page')
	expect([start, end]).toEqual([16, 16])
	await page.goto('/#/solo/part:listpane')
	const row = page.locator('.parasol-list-row').first()
	await expect(row).toBeVisible()
	const [left, right] = await sides(row, '.parasol-list')
	expect(left).toBe(right)
	expect(await kept()).toEqual([])
})

test('a page header beside its actions drops the line under its title', async ({ page }) => {
	await page.goto('/#/solo/part:pageheader')
	const header = page.getByTestId('pageheader-host')
	await expect(header.getByRole('heading', { name: 'Billing' })).toBeVisible()
	await expect(header.getByText('Plan, invoices and payment')).toBeHidden()
})

test('a code block’s actions are one ⋯ on its language’s line, clear of the code', async ({ page }) => {
	await page.goto('/#/solo/part:codeviews')
	const block = page.locator('.pm-code-block').first()
	await expect(block.getByTestId('code-actions')).toHaveAttribute('data-folded', '')
	const at = await block.evaluate((el) => {
		const box = (s: string) => el.querySelector(s)!.getBoundingClientRect()
		return { bar: box('.parasol-action-bar').bottom, code: box('pre').top, reach: parseFloat(getComputedStyle(el.querySelector('[data-testid="code-actions-more"]')!, '::after').height) }
	})
	expect(at.bar).toBeLessThanOrEqual(at.code + 0.5)
	expect(at.reach).toBeGreaterThanOrEqual(TOUCH)
	await block.getByTestId('code-actions-more').tap()
	await expect(page.getByTestId('code-actions-menu').getByRole('menuitem').first()).toHaveText(/Copy code/)
	await page.getByTestId('code-actions-wrap').tap()
	await expect(page.getByTestId('code-actions-menu')).toBeHidden()
})

test('the view toolbar fits a phone in one line of 44px controls, one of them for the views, and everything stays in reach', async ({ page }) => {
	await views(page)
	const bar = page.getByTestId('toolbar')
	await page.setViewportSize({ width: 440, height: 800 })
	const { bad, seen } = await sweepBar(page, { bar, host: page.getByTestId('view-host'), from: 440, to: 320, by: 5, parts: 'button', least: TOUCH })
	expect(bad, seen.join(' ')).toEqual([])
	await page.getByTestId('view-host').evaluate((el) => (el.style.cssText = ''))
	const menu = page.getByRole('menu').first()
	const close = async () => {
		await page.keyboard.press('Escape')
		await expect(page.getByRole('menu')).toHaveCount(0)
	}
	for (const width of [320, 355, 440]) {
		await page.setViewportSize({ width, height: 800 })
		await expect(bar).toHaveAttribute('data-step', width === 320 ? '5' : width === 355 ? '4' : '3')
		// One button for the views: every view, then the current view's own items.
		await expect(page.getByTestId('view-tabs').getByRole('button', { name: /All features/ })).toHaveCount(1)
		await page.getByTestId('view-options').tap()
		await expect(menu.getByRole('menuitemradio')).toHaveText(['All features', 'By area', 'Feature list', 'Pictures', 'By status', 'By day added', 'Quick look'])
		for (const item of ['view-edit', 'view-rename', 'view-duplicate-as', 'view-delete']) await expect(menu.getByTestId(item)).toBeVisible()
		// + is in the bar, or with no room for it in that menu.
		await expect(menu.getByRole('menuitem', { name: 'New view' })).toHaveCount(width === 320 ? 1 : 0)
		if (width === 320) {
			await menu.getByRole('menuitem', { name: 'New view' }).tap()
			await expect(page.getByRole('menuitem', { name: 'Gallery' })).toBeVisible()
			await page.keyboard.press('Escape')
		}
		await close()
		if (width !== 320) await expect(page.getByRole('button', { name: 'New view' })).toBeVisible()
		// Sort has its button, or is in the Filter and sort menu; it is in Settings either way.
		if (width === 440) await expect(page.getByTestId('panel-sort')).toBeVisible()
		else {
			await page.getByRole('button', { name: 'Filter and sort' }).tap()
			await expect(page.getByRole('menuitem', { name: 'Sort' })).toBeVisible()
			await close()
		}
		await page.getByTestId('settings-toggle').tap()
		await expect(page.getByTestId('settings-sort')).toBeVisible()
		await page.getByTestId('settings-close').tap()
		await expect(page.getByTestId('settings-panel')).toHaveCount(0)
	}
	// Picking a view closes the menu and shows it; by key, focus is back on the button.
	await page.getByTestId('view-options').press('Enter')
	await menu.getByRole('menuitemradio', { name: 'Feature list' }).press('Enter')
	await expect(page.getByRole('menu')).toHaveCount(0)
	await expect(page.getByTestId('list')).toBeVisible()
	await expect(page.getByTestId('view-options')).toHaveAccessibleName('Views: Feature list')
	await expect(page.getByTestId('view-options')).toBeFocused()
})

test('the browser’s Back closes the full-screen layer on top, and closing one by its button leaves no entry behind', async ({ page }) => {
	const list = await settings(page)
	const dialog = page.locator('.parasol-settings-dialog')
	const url = page.url()
	const back = async () => {
		await page.waitForTimeout(400)
		await page.evaluate(() => history.back())
	}
	// Settings: a page of it, then its list, then the app.
	await list.tap()
	await expect(dialog.getByRole('button', { name: 'Back to Settings' })).toBeVisible()
	await back()
	await expect(dialog.getByRole('button', { name: 'Back to Settings' })).toHaveCount(0)
	await expect(dialog).toBeVisible()
	await back()
	await expect(dialog).toHaveCount(0)
	expect(page.url()).toBe(url)
	// The Theme screen, from a page of Settings.
	await (await settings(page)).tap()
	await page.getByTestId('appearance-theme').tap()
	const theme = page.getByRole('dialog', { name: 'Theme' })
	await expect(theme).toBeVisible()
	await back()
	await expect(theme).toHaveCount(0)
	await expect(dialog.getByRole('button', { name: 'Back to Settings' })).toBeVisible()
	await dialog.getByRole('button', { name: 'Back to Settings' }).tap()
	await dialog.getByRole('button', { name: 'Close Settings' }).tap()
	await expect(dialog).toHaveCount(0)
	// The command bar.
	await page.waitForTimeout(400)
	await page.keyboard.press('ControlOrMeta+k')
	await expect(page.getByRole('combobox').first()).toBeVisible()
	await back()
	await expect(page.locator('.parasol-palette')).toHaveCount(0)
	expect(page.url()).toBe(url)
	// All of it closed: Back leaves the screen now.
	expect(await page.evaluate(() => history.state?.parasolLayers ?? [])).toEqual([])
})

for (const size of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
	test(`at ${size.width}px the command bar is a screen of its own: its rows end above the keyboard, and Esc and Back close it a layer at a time`, async ({ page }) => {
		await fakeKeyboard(page)
		await page.setViewportSize(size)
		await page.goto('/#/solo/part:commandpalette')
		const bar = page.getByRole('dialog', { name: 'Demo palette' })
		const field = bar.getByRole('combobox')
		const back = bar.getByRole('button', { name: 'Back to commands' })
		const open = () => page.getByRole('button', { name: 'Open the demo palette' }).tap()
		await open()
		await expect.poll(() => bar.boundingBox()).toEqual({ x: 0, y: 0, ...size })
		await expect(field).toHaveAccessibleName('Search the demo commands')
		await expect(field).toHaveAttribute('placeholder', 'Search')
		await expect(bar.locator('.parasol-palette-foot, [data-shortcut-keys]').filter({ visible: true })).toHaveCount(0)
		await takesFinger(bar.getByRole('button', { name: 'Cancel' }))
		await takesFinger(bar.getByRole('option'))
		// A keyboard over it: the last row can still be reached, and the page under it hasn't moved.
		const keys = 260
		await page.evaluate((keys) => (window as unknown as { keyboardUp(px: number): void }).keyboardUp(keys), keys)
		const last = bar.getByRole('option').last()
		await expect(async () => {
			await last.scrollIntoViewIfNeeded()
			const box = (await last.boundingBox())!
			expect(box.y + box.height).toBeLessThanOrEqual(size.height - keys)
		}).toPass()
		expect(await page.evaluate(() => scrollY)).toBe(0)
		await page.evaluate(() => (window as unknown as { keyboardUp(px: number): void }).keyboardUp(0))
		// A page: Back is 44px, clear of the field, whose text starts at its own padding with no room for a magnifier.
		const page2 = bar.getByRole('option', { name: 'Search documents' })
		await page2.tap()
		await takesFinger(back)
		const [backBox, fieldBox] = [(await back.boundingBox())!, (await field.boundingBox())!]
		expect(backBox.x).toBeGreaterThanOrEqual(0)
		expect(backBox.x + backBox.width).toBeLessThanOrEqual(fieldBox.x)
		const padding = await field.evaluate((el) => [getComputedStyle(el).paddingLeft, getComputedStyle(el).paddingRight])
		expect(padding[0]).toBe(padding[1])
		await page.keyboard.press('Escape')
		await expect(back).toHaveCount(0)
		await expect(bar).toBeVisible()
		await page.keyboard.press('Escape')
		await expect(bar).toHaveCount(0)
		await page.waitForTimeout(400)
		await open()
		await page2.tap()
		await expect(back).toBeVisible()
		await page.waitForTimeout(400)
		await page.evaluate(() => history.back())
		await expect(back).toHaveCount(0)
		await expect(bar).toBeVisible()
		await page.waitForTimeout(400)
		await page.evaluate(() => history.back())
		await expect(bar).toHaveCount(0)
	})
}

test('key caps don’t show on a touch screen, but where the keys are what it is about', async ({ page }) => {
	const caps = page.locator('[data-shortcut-keys]').filter({ visible: true })
	// A menu's rows, with no room left where the keys were.
	await page.goto('/#/solo/part:dropdownmenu')
	await opener(page, '[aria-haspopup="menu"]').tap()
	const keys = page.locator('[data-slot="dropdown-menu-shortcut"]:has([data-shortcut-keys])')
	await expect(keys.first()).toBeAttached()
	await expect(keys.filter({ visible: true })).toHaveCount(0)
	// An Undo toast.
	await page.goto('/#/solo/rule:19')
	await page.getByRole('button', { name: 'Archive a note' }).tap()
	await expect(page.locator('[data-toast-keys]')).toBeAttached()
	await expect(page.locator('[data-toast-keys]')).toBeHidden()
	// The keys themselves, and the sheet of shortcuts, but not its Close button's esc.
	await page.goto('/#/solo/part:shortcutkeys')
	await expect(caps).toHaveCount(5)
	await page.goto('/#/solo/part:shortcutsheet')
	await page.getByRole('button', { name: 'The demo\'s shortcuts' }).tap()
	const sheet = page.getByRole('dialog', { name: 'Demo shortcuts' })
	await expect(sheet.locator('li [data-shortcut-keys]').first()).toBeVisible()
	await expect(sheet.getByRole('button', { name: /^Close/ }).locator('[data-shortcut-keys]')).toBeHidden()
})

/** Lets a test raise a keyboard that lies over the page: `keyboardUp(px)` in it. */
async function fakeKeyboard(page: Page) {
	await page.addInitScript(() => {
		const size = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height')!.get!
		let covered = 0
		Object.defineProperty(window.visualViewport!, 'height', { get: () => size.call(window.visualViewport) - covered })
		Object.assign(window, {
			keyboardUp: (px: number) => {
				covered = px
				window.visualViewport!.dispatchEvent(new Event('resize'))
			},
		})
	})
}

for (const how of ['shortens the page', 'lies over the page'] as const) {
	test(`a keyboard that ${how} leaves the line being typed in sight, over the tools and the / menu`, async ({ page }) => {
		await fakeKeyboard(page)
		await views(page)
		await openRow(page).tap()
		const text = page.locator('.dv-page .ProseMirror')
		await text.locator(':scope > *').last().tap()
		await expect(text).toBeFocused()
		await expect(page.locator('[data-keyboard-toolbar]')).toBeVisible()
		await page.keyboard.press('ControlOrMeta+End')
		const { width, height } = page.viewportSize()!
		if (how === 'shortens the page') await page.setViewportSize({ width, height: height - 320 })
		else await page.evaluate(() => (window as unknown as { keyboardUp(px: number): void }).keyboardUp(320))
		/** From the caret's line down to what covers the page; negative when the line is under it. */
		const clear = (cover: string) =>
			page.evaluate((cover) => {
				const at = getSelection()!.anchorNode!
				const line = (at instanceof Element ? at : at.parentElement!).getBoundingClientRect()
				return document.querySelector(cover)!.getBoundingClientRect().top - line.bottom
			}, cover)
		await expect.poll(() => clear('[data-keyboard-toolbar]')).toBeGreaterThanOrEqual(0)
		for (let i = 0; i < 6; i++) await page.keyboard.press('Enter')
		await expect.poll(() => clear('[data-keyboard-toolbar]')).toBeGreaterThanOrEqual(0)
		await page.keyboard.type('/')
		await expect(page.getByTestId('slash-menu')).toBeVisible()
		await expect.poll(() => clear('[data-testid="slash-menu"]')).toBeGreaterThanOrEqual(0)
	})
}

test('a month fits a phone: seven days across with dots, the picked day’s events under them, and New for that day', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-11-23T12:00:00'))
	for (const [width, height] of [[390, 844], [320, 568]]) {
		await page.setViewportSize({ width, height })
		await page.goto('about:blank')
		await page.goto('/#/solo/part:calendarof')
		const cal = page.getByTestId('calendar')
		const items = cal.getByTestId('calendar-item')
		await expect(items).toHaveCount(2)
		// Nothing past the side, and each day a full-height target.
		expect(await cal.locator('.dv-cal-scroll').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
		await expect(cal.getByTestId('calendar-week').first().getByTestId('calendar-day')).toHaveCount(7)
		const day = (n: number) => cal.locator(`[data-day="2026-11-${n}"]`).getByTestId('calendar-pick')
		expect((await day(28).boundingBox())!.height).toBeGreaterThanOrEqual(TOUCH)
		await expect(day(28).locator('.dv-cal-dot')).toHaveCount(3)
		await day(28).tap()
		await expect(items).toHaveCount(4)
		for (const item of await items.all()) expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(TOUCH)
		// The names read whole.
		expect(await items.locator('[data-testid="title-text"]').evaluateAll((els) => els.every((el) => el.scrollWidth <= el.clientWidth))).toBe(true)
		// New on that day, its title typed in the list.
		await cal.getByTestId('calendar-add').tap()
		await expect(page.locator(':focus')).toBeEditable()
		await page.keyboard.type('Retro')
		await page.keyboard.press('Enter')
		await expect(items.filter({ hasText: 'Retro' })).toBeVisible()
		await expect(items).toHaveCount(5)
		// A tap opens an event.
		await items.filter({ hasText: 'Plan Q1' }).tap()
		await expect(page.getByTestId('page-close')).toBeVisible()
	}
})

test('in a phone’s month a swipe on an event scrolls, and one held drags to another day', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-11-23T12:00:00'))
	await page.goto('/#/solo/part:calendarof')
	const cal = page.getByTestId('calendar')
	await cal.locator('[data-day="2026-11-28"]').getByTestId('calendar-pick').tap()
	const item = cal.getByTestId('calendar-item').filter({ hasText: 'Plan Q1' })
	const from = await middleOf(item)
	const swipe = await finger(page)
	await swipe.down(from.x, from.y)
	await swipe.move(from.x, from.y - 120)
	await swipe.up()
	await expect(page.getByTestId('page-close')).toHaveCount(0)
	// The swipe's coasting ends first: a press on a list still moving only stops it.
	await cal.locator('.dv-cal-scroll').evaluate(async (el) => {
		for (let was = NaN, still = 0; still < 10; was = el.scrollTop) {
			await new Promise(requestAnimationFrame)
			still = el.scrollTop === was ? still + 1 : 0
		}
		el.scrollTop = 0
	})
	const at = await middleOf(item)
	const to = await middleOf(cal.locator('[data-day="2026-11-19"]'))
	const drag = await finger(page)
	await drag.down(at.x, at.y)
	await drag.rest()
	await drag.move(to.x, to.y)
	await expect(cal.locator('[data-day="2026-11-19"]')).toHaveClass(/drop/)
	await drag.up()
	await expect(item).toHaveCount(0)
	await cal.locator('[data-day="2026-11-19"]').getByTestId('calendar-pick').tap()
	await expect(item).toBeVisible()
})

for (const [part, row] of [['doctabs', 'ex-doc-fill'], ['doctabs', 'ex-doc-joined'], ['docgroups', '']] as const) {
	test(`document tabs under a finger keep their names, scroll, and close only by the open one’s 44px × (${row || part})`, async ({ page }) => {
		await page.goto(`/#/solo/part:${part}`)
		const strip = row ? page.getByTestId(row) : page.locator('.parasol-dtabs').first()
		const list = strip.getByRole('tablist')
		const tabs = strip.locator('.parasol-dtab:not(.pinned)')
		await expect(tabs.first()).toBeVisible()
		for (const label of await strip.locator('.parasol-dtab-label').all()) expect((await label.boundingBox())!.width).toBeGreaterThanOrEqual(80)
		const on = strip.locator('.parasol-dtab[data-state="on"]')
		const close = on.locator('.parasol-dtab-close')
		await expect(close).toHaveCSS('opacity', '1')
		await expect(close.locator('.parasol-dtab-x')).toBeVisible()
		// In two groups side by side a tab is wider than its row, which scrolls to its ×.
		const wider = await on.evaluate((el) => el.clientWidth > el.parentElement!.clientWidth)
		expect(wider).toBe(!row)
		if (wider) await list.evaluate((el) => (el.scrollLeft = el.querySelector<HTMLElement>('[data-state="on"] .parasol-dtab-close')!.getBoundingClientRect().right - el.getBoundingClientRect().right + el.scrollLeft))
		/** What a tap lands on at the end of a tab. */
		const box = (await close.boundingBox())!
		expect([Math.round(box.width), Math.round(box.height)]).toEqual([TOUCH, TOUCH])
		const hits = (x: number, y: number) => page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.parasol-dtab-close'), [x, y])
		expect(await hits(box.x + 2, box.y + 2)).toBe(true)
		expect(await hits(box.x + box.width - 3, box.y + box.height - 3)).toBe(true)
		// The last tab, opened: it scrolls into view, whole. Its end was no × until then.
		const last = tabs.last()
		const count = await tabs.count()
		await list.evaluate((el) => (el.scrollLeft = el.scrollWidth))
		const edge = (await last.boundingBox())!
		await page.touchscreen.tap(edge.x + edge.width - 10, edge.y + edge.height / 2)
		await expect(last).toHaveAttribute('data-state', 'on')
		await expect(tabs).toHaveCount(count)
		const inView = () =>
			on.evaluate((el) => {
				const [tab, strip] = [el.getBoundingClientRect(), el.parentElement!.getBoundingClientRect()]
				// One wider than the row fills it.
				if (tab.width > strip.width) return tab.left <= strip.left + 1 && tab.right >= strip.right - 1
				return tab.left >= strip.left - 1 && tab.right <= strip.right + 1
			})
		// In view and still: on its way there the row can pass a place that shows the tab.
		let left = NaN
		const settled = async () => {
			const before = left
			left = (await on.boundingBox())!.x
			return Math.abs(left - before) < 0.5 && (await inView())
		}
		await expect.poll(settled, { intervals: [200] }).toBe(true)
		// A finger's drag scrolls the row: no tab is lifted.
		const at = await middleOf(on)
		const was = await list.evaluate((el) => el.scrollLeft)
		expect(was).toBeGreaterThan(0)
		const swipe = await finger(page)
		await swipe.down(at.x, at.y)
		await swipe.move(at.x + 60, at.y)
		await expect(page.locator('.parasol-dtabs-ghost')).toHaveCount(0)
		await swipe.up()
		await expect.poll(() => list.evaluate((el) => el.scrollLeft)).toBeLessThan(was)
		await close.scrollIntoViewIfNeeded()
		await close.tap()
		await expect(tabs).toHaveCount(count - 1)
	})
}

test('a pane’s closable tab has its 44px × only while it is open', async ({ page }) => {
	await page.goto('/#/solo/part:panetabs')
	const strip = page.getByTestId('ex-pane-scroll')
	const notes = strip.locator('.parasol-ptab', { hasText: 'Notes' })
	const close = notes.locator('.parasol-ptab-close')
	await expect(close).toHaveCSS('opacity', '0')
	await strip.getByRole('tablist').evaluate((el) => (el.scrollLeft = el.scrollWidth))
	const box = (await notes.boundingBox())!
	await page.touchscreen.tap(box.x + box.width - 6, box.y + box.height / 2)
	await expect(notes).toHaveAttribute('data-state', 'on')
	await expect(close).toHaveCSS('opacity', '1')
	const target = (await close.boundingBox())!
	expect([Math.round(target.width), Math.round(target.height)]).toEqual([TOUCH, TOUCH])
	// Its name isn't under the ×.
	const name = (await notes.locator('.parasol-ptab-label').boundingBox())!
	expect(name.x + name.width).toBeLessThanOrEqual(target.x + 1)
	await close.tap()
	await expect(notes).toHaveCount(0)
})

for (const [part, box] of [['contenttable', '.parasol-content-table-scroll'], ['tabletools', '.pm-table']]) {
	test(`a wide table fades on a side with more to scroll to, and only then (${part})`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 568 })
		await page.goto(`/#/solo/part:${part}`)
		const table = page.locator(box).last()
		await expect(table).toBeVisible()
		const ends = () => table.evaluate((el) => ((m) => [/right, rgba\(0, 0, 0, 0\)/.test(m), /rgba\(0, 0, 0, 0\)\)$/.test(m)])(getComputedStyle(el).maskImage))
		await expect.poll(ends).toEqual([false, true])
		await table.evaluate((el) => (el.scrollLeft = 20))
		await expect.poll(ends).toEqual([true, true])
		await table.evaluate((el) => (el.scrollLeft = el.scrollWidth))
		await expect.poll(ends).toEqual([true, false])
		await page.setViewportSize({ width: 1000, height: 700 })
		await expect(table).toHaveCSS('mask-image', 'none')
		if (part === 'contenttable') expect((await page.locator('.parasol-content-table-copy').first().boundingBox())!.height).toBeGreaterThanOrEqual(TOUCH)
	})
}

// The site isn't on the catalog's server, so this builds it once and reads every demo's phone screens in one test.
test('the site on a phone: every demo’s bars stay inside its frame, and the landing page’s controls clear each other', async ({ page }) => {
	test.setTimeout(5 * 60_000)
	const dist = await buildApp(join(REPO, 'apps/site'))
	const server = await serve(dist)
	const row = (text: string | RegExp) => page.locator('.parasol-sidebar-item:visible', { hasText: text }).first()
	/** What a bar on the screen holds that is past the demo's frame. */
	const outside = () =>
		page.locator('[data-demo]').evaluate((frame) => {
			const f = frame.getBoundingClientRect()
			return [...frame.querySelectorAll<HTMLElement>('header button, [data-stack-bar] button, [role="toolbar"] button')]
				.filter((b) => b.checkVisibility() && !b.closest('[inert]'))
				.filter((b) => b.getBoundingClientRect().right > f.right + 0.5 || b.getBoundingClientRect().left < f.left - 0.5)
				.map((b) => b.getAttribute('aria-label') ?? b.textContent)
		})
	try {
		for (const width of [390, 320]) {
			await page.setViewportSize({ width, height: 844 })
			const fits = async (where: string) => expect.poll(outside, `${where} at ${width}px`).toEqual([])
			const demo = async (id: string) => {
				await page.goto(`${server.url}demos.html?demo=${id}`)
				await fits(`${id}, home`)
			}

			await demo('helpdesk')
			await row('Inbox').tap()
			await fits('helpdesk, a view')
			// Not assigned to you, so every action applies.
			await page.locator('[data-row-id]', { hasText: 'Can’t sign in' }).first().tap()
			await expect(page.getByTestId('conversation')).toBeVisible()
			await fits('helpdesk, a conversation')
			await page.getByTestId('conversation-menu').tap()
			for (const name of ['Assign to me', 'Snooze', 'Show details']) await expect(page.getByRole('menuitem', { name })).toBeVisible()

			for (const [id, first] of [['tasks', 'Today'], ['data', /./], ['chat', 'Themes']] as const) {
				await demo(id)
				await row(first).tap()
				await fits(`${id}, a view`)
			}

			await demo('notes')
			await row('Getting Started').tap()
			await fits('notes, a folder')
			// Set Tags opens its picker over the list, and the list stays.
			await page.getByTestId('notes-tags-placeholder').first().tap()
			await expect(page.getByTestId('notes-tags-picker')).toBeVisible()
			await expect(page.getByTestId('notes-page')).toHaveCount(0)
			await page.keyboard.press('Escape')
			await expect(page.getByTestId('notes-tags-picker')).toHaveCount(0)
			// A tag's chip gives its tap to the row.
			await page.getByTestId('notes-note').first().locator('.notes-tags').tap({ position: { x: 12, y: 10 } })
			await expect(page.getByTestId('notes-crumbs')).toHaveText('Welcome to Notes')
			await fits('notes, a note')
			await page.getByTestId('notes-note-menu').tap()
			await expect(page.getByTestId('notes-menu-bookmark')).toBeVisible()

			await page.goto(server.url)
			for (const id of ['data-views', 'shell', 'command']) {
				const box = page.locator(`.lp-media[data-section="${id}"]`)
				await box.scrollIntoViewIfNeeded()
				await expect(box).toHaveAttribute('data-mounted', '', { timeout: 20_000 })
				const frame = (await box.boundingBox())!
				if (id === 'command') {
					const button = (await box.getByRole('button', { name: /^Open the command bar/ }).boundingBox())!
					expect(button.x, `the command bar's button at ${width}px`).toBeGreaterThanOrEqual(frame.x)
					expect(button.x + button.width).toBeLessThanOrEqual(frame.x + frame.width)
					continue
				}
				const open = (await box.getByRole('button', { name: 'Full screen' }).boundingBox())!
				const parts = await box.locator('[data-x-bar] :is(button, [role="radio"]):visible').all()
				expect(parts.length).toBeGreaterThan(0)
				for (const part of parts) {
					const r = (await part.boundingBox())!
					expect(r.x + r.width, `${id}'s switcher ends before Full screen at ${width}px`).toBeLessThanOrEqual(open.x)
					expect(Math.abs(r.y + r.height / 2 - open.y - open.height / 2), `${id}'s switcher is level with Full screen at ${width}px`).toBeLessThanOrEqual(1)
				}
			}
			expect(await page.locator('.lp-steps .lp-code').evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).length), 'commands cut under Copy').toBe(0)
		}
		// The long label shows from 720px: its two words keep their space.
		await page.setViewportSize({ width: 844, height: 390 })
		const gap = await page.locator('.lp-foot-long').evaluate((e) => {
			const range = document.createRange()
			range.setStart(e.firstChild!, 0)
			range.setEnd(e.firstChild!, 1)
			return range.getBoundingClientRect().width
		})
		expect(gap, 'the space in “MIT license”').toBeGreaterThan(2)
	} finally {
		await server.close()
		removeBuild(dist)
	}
})

test('the settings panel and a list’s rows start their text 16px in on a phone', async ({ page }) => {
	await views(page)
	const inset = (el: Locator) => el.evaluate((el) => {
		const range = document.createRange()
		range.selectNodeContents(el)
		return Math.round(range.getBoundingClientRect().left - el.closest('.dv-body, .dv-list')!.getBoundingClientRect().left)
	})
	await page.getByTestId('settings-toggle').first().tap()
	await expect.poll(() => inset(page.locator('.dv-settings-title'))).toBe(16)
	expect(await inset(page.locator('[data-settings-row]').first())).toBe(16)
})

// iOS pulls about a box that is one pixel over on an axis, and overscroll-behavior on the axis it does
// scroll doesn't stop it: markScrolls shuts that axis.
test('a wide table a pixel too tall can’t be dragged down', async ({ page }) => {
	await views(page)
	const table = page.locator('.dv-scroll[role], .dv-table .dv-scroll, .dv-scroll.parasol-scroll-inset').first()
	await expect(table).toHaveAttribute('data-scrolls-x')
	// Its own height set a pixel short of what it holds.
	const over = (px: number) => table.evaluate((el, px) => {
		el.style.height = 'auto'
		el.style.maxHeight = 'none'
		el.style.height = `${el.scrollHeight - px}px`
	}, px)
	await over(1)
	await expect(table).toHaveCSS('overflow-y', 'hidden')
	await over(100)
	await expect(table).toHaveCSS('overflow-y', 'auto')
	await expect(table).toHaveCSS('overscroll-behavior-y', 'none')
})
