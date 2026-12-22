import { devices, expect, test, type Page } from '@playwright/test'
import { finger, middleOf } from './views-helpers'

// A phone under a finger (iPhone 13: 390px, a coarse pointer, touch). No other spec runs with a coarse
// pointer, so no shared sweep sees what the kit does there: a table's Open shows with no hover, menus
// have 44px rows, and a row's page is a full-height sheet with its labels over their values.
const { defaultBrowserType: _, ...iphone } = devices['iPhone 13']
test.use(iphone)

const TOUCH = 44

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
	await page.getByRole('button', { name: /more/ }).first().tap()
	const rows = page.getByRole('menuitem')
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
	const at = await middleOf(trigger)
	// As a short screen leaves it: the menu opens over the button, a row right under the finger.
	await page.addStyleTag({ content: `[data-bits-floating-content-wrapper] { transform: translate(${at.x - 40}px, ${at.y - 20}px) !important }` })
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
