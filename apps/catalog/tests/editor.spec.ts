import { expect, test, type Page } from '@playwright/test'
import { pointerFree } from './views-helpers'

// The page editor's block grip (rule 81's example, alone): drag a block by its grip, open the
// grip's menu (a click or ⌘/) and act on the block, and drag a box selection by one of its grips.

const blocks = (page: Page) => page.locator('.pm-doc > *')
const texts = (page: Page) => blocks(page).evaluateAll((els) => els.map((el) => (el.textContent ?? '').trim()))
const block = (page: Page, text: string) => blocks(page).filter({ hasText: text }).first()

async function open(page: Page) {
	await page.goto('/#/solo/rule:81')
	await expect(page.locator('.pm-doc')).toBeVisible()
}

/** Hovers a block and returns its grip's middle. */
async function gripOf(page: Page, text: string) {
	await pointerFree(page)
	const box = (await block(page, text).boundingBox())!
	await page.mouse.move(box.x + 8, box.y + box.height / 2)
	const grip = page.getByTestId('block-grip')
	await expect(grip).toBeVisible()
	const g = (await grip.boundingBox())!
	// Beside the block, level with its first line.
	expect(g.x + g.width).toBeLessThanOrEqual(box.x)
	expect(g.y).toBeGreaterThanOrEqual(box.y - 4)
	expect(g.y).toBeLessThan(box.y + 24)
	return { x: g.x + g.width / 2, y: g.y + g.height / 2 }
}

test('a block drags to a new place by its grip, its sub-rows with it', async ({ page }) => {
	await open(page)
	const before = await texts(page)
	expect(before.slice(2, 6)).toEqual(['Tent', 'Poles', 'Pegs', 'Stove'])
	const grip = await gripOf(page, 'Tent')
	const target = (await block(page, 'A row takes').boundingBox())!
	await page.mouse.move(grip.x, grip.y)
	await page.mouse.down()
	await page.mouse.move(grip.x, grip.y + 10, { steps: 3 })
	// Over the lower half of the last-but-one paragraph: the line shows where the rows will land.
	await page.mouse.move(grip.x, target.y + target.height * 0.75, { steps: 8 })
	await expect(page.getByTestId('block-drop-line')).toBeVisible()
	await page.mouse.up()
	await expect(page.getByTestId('block-drop-line')).toBeHidden()
	const after = await texts(page)
	expect(after.indexOf('Stove')).toBeLessThan(after.indexOf('Tent'))
	expect(after.slice(after.indexOf('Tent'), after.indexOf('Tent') + 3)).toEqual(['Tent', 'Poles', 'Pegs'])
	expect(after.indexOf('Tent')).toBe(after.indexOf('A row takes its sub-rows with it.') + 1)
	// One undo puts it back.
	await page.keyboard.press('ControlOrMeta+z')
	await expect.poll(() => texts(page)).toEqual(before)
})

test('the grip opens the block menu: turn into, duplicate, move, delete', async ({ page }) => {
	await open(page)
	const grip = await gripOf(page, 'Stove')
	await page.mouse.click(grip.x, grip.y)
	const menu = page.getByTestId('block-menu')
	await expect(menu).toBeVisible()
	await expect(menu.getByRole('menuitem')).toHaveCount(10)
	// Cut, Copy and Duplicate come first, then Turn into and Color.
	expect((await menu.getByRole('menuitem').allInnerTexts()).map((t) => t.split('\n')[0].trim()).slice(0, 5)).toEqual(['Cut', 'Copy', 'Duplicate', 'Turn into', 'Color'])

	await page.getByTestId('block-duplicate').click()
	await expect(menu).toBeHidden()
	await expect.poll(async () => (await texts(page)).filter((t) => t === 'Stove').length).toBe(2)
	await page.keyboard.press('ControlOrMeta+z')
	await expect.poll(async () => (await texts(page)).filter((t) => t === 'Stove').length).toBe(1)

	await page.mouse.click(grip.x, grip.y)
	await page.getByTestId('block-turn-into').click()
	await page.getByTestId('block-to-h3').click()
	await expect(page.locator('.pm-doc > h3')).toHaveText('Stove')
	// A menu blocks the page behind it until it has gone (the kit's menus all do).
	await expect(menu).toBeHidden()

	const turned = await gripOf(page, 'Stove')
	await page.mouse.click(turned.x, turned.y)
	await page.getByTestId('block-move-up').click()
	await expect(menu).toBeHidden()
	const moved = await texts(page)
	expect(moved.indexOf('Stove')).toBeLessThan(moved.indexOf('Tent'))

	// ⌘/ opens the menu for the block holding the caret.
	await block(page, 'A row takes').click()
	// With the pointer away, the grip sits beside the caret's block: the editor has the caret there.
	await page.mouse.move(0, 0)
	const row = (await block(page, 'A row takes').boundingBox())!
	await expect.poll(async () => Math.abs((await page.getByTestId('block-grip').boundingBox())!.y + 10 - (row.y + row.height / 2))).toBeLessThan(6)
	await page.keyboard.press('ControlOrMeta+/')
	await expect(menu).toBeVisible()
	await page.getByTestId('block-delete').click()
	await expect(menu).toBeHidden()
	expect(await texts(page)).not.toContain('A row takes its sub-rows with it.')
	// The page has focus again: typing goes on.
	await expect(page.locator('.pm-doc')).toBeFocused()
})

test('a grip click selects its block; Shift+click extends; Escape selects the caret’s block', async ({ page }) => {
	await open(page)
	const selected = page.locator('.pm-doc > .pm-block-selected')
	const grip = await gripOf(page, 'Stove')
	await page.mouse.click(grip.x, grip.y)
	await expect(page.getByTestId('block-menu')).toBeVisible()
	await expect(selected).toHaveCount(1)
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('block-menu')).toBeHidden()
	await expect(selected).toHaveCount(1)
	const tent = await gripOf(page, 'Tent')
	await page.keyboard.down('Shift')
	await page.mouse.click(tent.x, tent.y)
	await page.keyboard.up('Shift')
	await expect(page.getByTestId('block-menu')).toBeHidden()
	expect(await selected.count()).toBeGreaterThan(1)
	await page.keyboard.press('Escape')
	await expect(selected).toHaveCount(0)
	await block(page, 'A row takes').click()
	await page.keyboard.press('Escape')
	await expect(selected).toHaveCount(1)
	await expect(selected).toContainText('A row takes')
})

test('a grip on a box-selected block drags every selected block', async ({ page }) => {
	await open(page)
	// A box from the margin over the first two paragraphs (heading and intro).
	const heading = (await block(page, 'Packing list').boundingBox())!
	const intro = (await block(page, 'Start a drag').boundingBox())!
	await page.mouse.move(heading.x - 30, heading.y + 2)
	await page.mouse.down()
	await page.mouse.move(heading.x + 40, intro.y + intro.height / 2, { steps: 6 })
	await page.mouse.up()
	await expect(page.locator('.pm-doc > .pm-block-selected')).toHaveCount(2)

	const grip = await gripOf(page, 'Start a drag')
	const last = (await blocks(page).last().boundingBox())!
	await page.mouse.move(grip.x, grip.y)
	await page.mouse.down()
	await page.mouse.move(grip.x, last.y + last.height + 20, { steps: 10 })
	await page.mouse.up()
	const after = await texts(page)
	expect(after.slice(-2)).toEqual(['Packing list', 'Start a drag in the margin to the left of this line, and pull it down.'])
	// Still selected where they landed.
	await expect(page.locator('.pm-doc > .pm-block-selected')).toHaveCount(2)
})

test('the grip shows quickly on hover and beside the caret block', async ({ page }) => {
	await open(page)
	const grip = page.getByTestId('block-grip')
	await expect(grip).toBeHidden()
	await block(page, 'Stove').click()
	await page.mouse.move(0, 0)
	// The keyboard reveals it too: it sits beside the block holding the caret.
	await expect(grip).toBeVisible()
	const box = (await block(page, 'Pegs').boundingBox())!
	const t0 = Date.now()
	await page.mouse.move(box.x + 8, box.y + box.height / 2)
	await expect.poll(async () => Math.abs((await grip.boundingBox())!.y + 10 - (box.y + box.height / 2)), { intervals: [16] }).toBeLessThan(6)
	expect(Date.now() - t0).toBeLessThan(300)
})

test('every kind of block has its grip at one x: a page block’s fill reaching into the gutter doesn’t move it', async ({ page }) => {
	await page.goto('/#/solo/part:pageeditor')
	const doc = page.locator('.pm-doc')
	await expect(doc.locator('> .pm-page')).toBeVisible()
	const grip = page.getByTestId('block-grip')
	const seen: Record<string, number> = {}
	for (const el of await doc.locator('> *').all()) {
		const box = (await el.boundingBox())!
		const kind = await el.evaluate((e) => (e.classList.contains('pm-page') ? 'page' : (e.className.match(/pm-[a-z-]+/)?.[0] ?? e.tagName.toLowerCase())))
		await page.mouse.move(box.x + 4, box.y + Math.min(box.height / 2, 10))
		// Beside this block, level with its first line.
		await expect.poll(async () => (await grip.boundingBox())!.y).toBeGreaterThan(box.y - 8)
		expect((await grip.boundingBox())!.y).toBeLessThan(box.y + Math.min(box.height, 40))
		const x = Math.round((await grip.boundingBox())!.x)
		seen[kind] ??= x
	}
	expect(Object.keys(seen)).toEqual(expect.arrayContaining(['p', 'page', 'pm-directive', 'h2']))
	// One x for all of them.
	expect(new Set(Object.values(seen)), JSON.stringify(seen)).toHaveProperty('size', 1)
	// And the page block's title starts where a paragraph's text does.
	const pageText = (await doc.locator('> .pm-page .pm-page-icon').boundingBox())!.x
	const paraText = (await doc.locator('> p').first().boundingBox())!.x
	expect(Math.round(pageText)).toBe(Math.round(paraText))
})

// Paste fitting, the nested-list clipboard, box select + Delete, the + insert line.

/** Sends a paste of this HTML (and text) to the editor, as the browser would. */
async function paste(page: Page, html: string, text = '') {
	await page.locator('.pm-doc').evaluate(
		(el, [h, t]) => {
			const data = new DataTransfer()
			data.setData('text/html', h)
			if (t) data.setData('text/plain', t)
			el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
		},
		[html, text],
	)
}

/** Sends a copy to the editor and returns what it put on the clipboard. */
async function copy(page: Page) {
	return page.locator('.pm-doc').evaluate((el) => {
		const data = new DataTransfer()
		el.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }))
		return { html: data.getData('text/html'), text: data.getData('text/plain') }
	})
}

test('a paste into a heading keeps the heading, and the rest follows as blocks', async ({ page }) => {
	await open(page)
	const heading = page.locator('.pm-doc > h2')
	await heading.click()
	await page.keyboard.press('End')
	await paste(page, '<ul><li><b>for the hills</b></li></ul><p>Pasted after it.</p>', '- for the hills\n\nPasted after it.')
	await expect(heading).toHaveText('Packing listfor the hills')
	await expect(heading.locator('strong')).toHaveText('for the hills')
	const after = await texts(page)
	expect(after.slice(0, 2)).toEqual(['Packing listfor the hills', 'Pasted after it.'])
	// Hidden text in pasted HTML never lands.
	await block(page, 'Pasted after it.').click()
	await page.keyboard.press('End')
	await paste(page, '<p>Seen<span style="display:none"> secret</span></p>')
	await expect(block(page, 'Pasted after it.')).toHaveText('Pasted after it.Seen')
})

test('copying list rows writes nested lists and Markdown, and they paste back as rows', async ({ page }) => {
	await open(page)
	// A box over the rows: Tent takes Poles and Pegs along.
	const tent = (await block(page, 'Tent').boundingBox())!
	await page.mouse.move(tent.x - 30, tent.y + 2)
	await page.mouse.down()
	await page.mouse.move(tent.x + 20, tent.y + tent.height / 2, { steps: 4 })
	await page.mouse.up()
	await expect(page.locator('.pm-doc > .pm-block-selected')).toHaveCount(3)
	const out = await copy(page)
	expect(out.html).toBe('<ul><li>Tent<ul><li>Poles</li><li>Pegs</li></ul></li></ul>')
	expect(out.text).toBe('- Tent\n  - Poles\n  - Pegs')
	// Pasted on an empty line at the end: flat rows again, at their depths.
	// At the end of the last line's text (its middle, near the divider, is the + line's).
	const last = block(page, 'Hover the edge')
	const lb = (await last.boundingBox())!
	await last.click({ position: { x: lb.width - 4, y: lb.height / 2 } })
	await page.keyboard.press('End')
	await page.keyboard.press('Enter')
	await paste(page, out.html, out.text)
	const rows = page.locator('.pm-doc > [data-flat-list-item]')
	await expect(rows).toHaveCount(7)
	expect(await rows.evaluateAll((els) => els.slice(4).map((el) => `${el.getAttribute('data-depth')}:${el.textContent}`))).toEqual(['0:Tent', '1:Poles', '1:Pegs'])
})

test('a box selection deletes with Delete, and undo brings it back', async ({ page }) => {
	await open(page)
	const before = await texts(page)
	const stove = (await block(page, 'Stove').boundingBox())!
	const para = (await block(page, 'A row takes').boundingBox())!
	await page.mouse.move(stove.x - 30, stove.y + 2)
	await page.mouse.down()
	await page.mouse.move(stove.x + 20, para.y + para.height / 2, { steps: 5 })
	await page.mouse.up()
	await expect(page.locator('.pm-doc > .pm-block-selected')).toHaveCount(2)
	await page.keyboard.press('Delete')
	await expect.poll(() => texts(page)).toEqual(before.filter((t) => t !== 'Stove' && t !== 'A row takes its sub-rows with it.'))
	await page.keyboard.press('ControlOrMeta+z')
	await expect.poll(() => texts(page)).toEqual(before)
	await expect(page.locator('.pm-doc > .pm-block-selected')).toHaveCount(2)
})

test('the + line on a divider’s edge adds a paragraph there', async ({ page }) => {
	await open(page)
	const rule = page.locator('.pm-doc > hr')
	const r = (await rule.boundingBox())!
	const count = await blocks(page).count()
	// Just under the divider: the line shows on its bottom edge.
	const doc = (await page.locator('.pm-doc').boundingBox())!
	await page.mouse.move(doc.x + doc.width / 3, r.y + r.height + 4)
	const plus = page.getByTestId('insert-line')
	await expect(plus).toBeVisible()
	await plus.click()
	await expect(blocks(page)).toHaveCount(count + 1)
	// The new empty paragraph is right after the divider, holding the caret.
	const next = await rule.evaluate((el) => ({ tag: el.nextElementSibling?.tagName, text: el.nextElementSibling?.textContent }))
	expect(next).toEqual({ tag: 'P', text: '' })
	await page.keyboard.type('Typed here')
	await expect(page.locator('.pm-doc > hr + p')).toHaveText('Typed here')
	// Not offered beside a page of text.
	const intro = (await block(page, 'Start a drag').boundingBox())!
	await page.mouse.move(doc.x + doc.width / 3, intro.y + intro.height)
	await expect(plus).toBeHidden()
})

test('a key pressed right after a click acts on the caret the click put down', async ({ page }) => {
	await open(page)
	const before = await texts(page)
	// No wait: Chrome reports the click's selection after the keys reach the page.
	await block(page, 'Stove').click()
	await page.keyboard.press('End')
	await page.keyboard.press('Enter')
	await page.keyboard.type('Lantern')
	await expect.poll(() => texts(page)).toEqual([...before.slice(0, before.indexOf('Stove') + 1), 'Lantern', ...before.slice(before.indexOf('Stove') + 1)])
})

test('the format bar wears the menu surface: a hairline edge, the ring while its link field has focus', async ({ page }) => {
	await open(page)
	await block(page, 'Start a drag').dblclick()
	const bar = page.getByTestId('format-bar')
	await expect(bar).toBeVisible()
	const colours = () => bar.evaluate((el) => ({ edge: getComputedStyle(el).borderTopColor, text: getComputedStyle(el).color }))
	const { edge, text } = await colours()
	// A bare `border` would draw in the text colour.
	expect(edge).not.toBe(text)
	await bar.getByRole('button', { name: 'Link', exact: true }).click()
	// The Link button shows the field and focuses it (an attachment: Svelte's `autofocus` doesn't once the page has focus).
	await expect(bar.getByLabel('Link address')).toBeFocused()
	await expect.poll(async () => (await colours()).edge).not.toBe(edge)
})

test('the / menu is a kit menu: the first block highlighted, ↑↓ move it, ↵ picks, Esc closes only the menu (rule 102)', async ({ page }) => {
	await open(page)
	await block(page, 'Stove').click()
	await page.keyboard.press('End')
	await page.keyboard.press('Enter')
	await page.keyboard.type('/')
	const menu = page.getByTestId('slash-menu')
	await expect(menu).toBeVisible()
	// The shared menu surface and row, so its highlight is the one every menu uses.
	await expect(menu).toHaveAttribute('data-parasol-menu', '')
	const lit = menu.locator('[data-highlighted]')
	await expect(lit).toHaveCount(1)
	await expect(lit).toHaveAttribute('aria-selected', 'true')
	const first = (await lit.textContent())!.trim()
	const fill = await lit.evaluate((el) => getComputedStyle(el).backgroundColor)
	const surface = await menu.evaluate((el) => getComputedStyle(el).backgroundColor)
	expect(fill).not.toBe(surface)
	await page.keyboard.press('ArrowDown')
	await expect(lit).toHaveCount(1)
	await expect(lit).not.toHaveText(first)
	await page.keyboard.press('ArrowUp')
	await expect(lit).toHaveText(first)
	await page.keyboard.press('ArrowUp') // wraps to the last
	await expect(menu.locator('[role=option]').last()).toHaveAttribute('data-highlighted', '')
	// The caret never left the text.
	await expect(page.locator('.pm-doc')).toBeFocused()
	await page.keyboard.press('Escape')
	await expect(menu).toHaveCount(0)
	await expect(page.locator('.pm-doc')).toBeFocused()
	// ↵ picks the highlighted block.
	// A later / on the same line opens it again.
	await page.keyboard.type(' /quote')
	await expect(menu).toBeVisible()
	await page.keyboard.press('Enter')
	await expect(menu).toHaveCount(0)
	await expect(page.locator('.pm-doc blockquote')).toHaveCount(1)
})

test('the / menu closes when its editor loses focus without a blur (its pane went inert)', async ({ page }) => {
	await open(page)
	await block(page, 'Stove').click()
	await page.keyboard.press('End')
	await page.keyboard.type(' /')
	const menu = page.getByTestId('slash-menu')
	await expect(menu).toBeVisible()
	// A page that closes makes its pane inert: the browser drops focus and fires no blur.
	await page.locator('.page').evaluate((el) => el.setAttribute('inert', ''))
	await page.keyboard.press('ArrowDown')
	await expect(menu).toHaveCount(0)
})

test('Hemingway mode moves a page’s title down with the text: the title-to-text gap stays, the line sits 40% down', async ({ page }) => {
	await page.goto('/#/solo/part:hemingway')
	const pane = page.getByTestId('hemingway-pane')
	const title = page.getByTestId('hemingway-title')
	const first = pane.locator('.pm-doc > *').first()
	await expect(first).toBeVisible()
	const gap = async () => (await first.boundingBox())!.y - ((await title.boundingBox())!.y + (await title.boundingBox())!.height)
	// Mode off: the usual gap.
	await page.getByRole('switch', { name: 'Hemingway mode' }).click()
	await expect(pane.locator('.pm-doc.pm-hw-anchored')).toHaveCount(0)
	const off = await gap()
	await page.getByRole('switch', { name: 'Hemingway mode' }).click()
	await expect(pane.locator('.pm-doc.pm-hw-anchored')).toHaveCount(1)
	// The caret in the first paragraph: its line comes to the anchor, the title above it at its usual gap.
	await first.click()
	await expect.poll(gap).toBeCloseTo(off, 0)
	const p = (await pane.boundingBox())!
	await expect
		.poll(async () => {
			const caret = await page.evaluate(() => {
				const r = getSelection()!.getRangeAt(0).getBoundingClientRect()
				return r.top + r.height / 2
			})
			return Math.abs(caret - (p.y + p.height * 0.4))
		})
		.toBeLessThan(16)
})

test('closing a picture’s menu gives focus back to its own button, not the first picture’s', async ({ page }) => {
	await page.goto('/#/solo/part:pictureview')
	const buttons = page.getByTestId('picture-bar-more')
	await expect(buttons).toHaveCount(2)
	for (const i of [0, 1]) {
		await buttons.nth(i).click()
		await expect(page.getByRole('menu')).toBeVisible()
		await page.keyboard.press('Escape')
		await expect(page.getByRole('menu')).toHaveCount(0)
		await expect(buttons.nth(i)).toBeFocused()
	}
})
