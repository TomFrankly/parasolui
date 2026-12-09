import { expect, test, type Page } from '@playwright/test'
import { fixmeKnown } from './fixme'

// A grip drag with the real pointer (rule 81's example, alone): the ghost that
// follows the pointer, the depth picked by moving sideways, Alt to duplicate, a drop into a quote.
// The drop rules without a pointer are packages/editor/src/behaviour/drag.test.ts.

const blocks = (page: Page) => page.locator('.pm-doc[contenteditable] > *')
const texts = (page: Page) => blocks(page).evaluateAll((els) => els.map((el) => (el.textContent ?? '').trim()))
const block = (page: Page, text: string) => blocks(page).filter({ hasText: text }).first()
const ghost = (page: Page) => page.getByTestId('block-drag-ghost')
const line = (page: Page) => page.getByTestId('block-drop-line')

async function open(page: Page) {
	await page.goto('/#/solo/rule:81')
	await expect(page.locator('.pm-doc')).toBeVisible()
}

/** Hovers a block and returns its grip's middle. */
async function gripOf(page: Page, text: string) {
	const box = (await block(page, text).boundingBox())!
	await page.mouse.move(box.x + 8, box.y + box.height / 2)
	const grip = page.getByTestId('block-grip')
	await expect.poll(async () => Math.abs((await grip.boundingBox())!.y + 11 - (box.y + Math.min(box.height, 26) / 2))).toBeLessThan(8)
	const g = (await grip.boundingBox())!
	return { x: g.x + g.width / 2, y: g.y + g.height / 2 }
}

/** Presses a block's grip and moves past the drag threshold. */
async function pickUp(page: Page, text: string) {
	const grip = await gripOf(page, text)
	await page.mouse.move(grip.x, grip.y)
	await page.mouse.down()
	await page.mouse.move(grip.x, grip.y + 10, { steps: 3 })
	return grip
}

/** Types at a new line under the page's last block. */
async function typeBelow(page: Page, text: string) {
	const doc = (await page.locator('.pm-doc').boundingBox())!
	const last = (await blocks(page).last().boundingBox())!
	await page.mouse.click(doc.x + doc.width / 2, last.y + last.height + 12)
	await page.keyboard.type(text)
}

test('the ghost: the dragged rows drawn faded at the pointer, the sources highlighted, gone after the drop', async ({ page }) => {
	await open(page)
	await pickUp(page, 'Tent')
	const target = (await block(page, 'A row takes').boundingBox())!
	const pointer = { x: target.x + 40, y: target.y + target.height * 0.75 }
	await page.mouse.move(pointer.x, pointer.y, { steps: 8 })
	await expect(ghost(page)).toBeVisible()
	// The rows themselves, nested row and all, in the page's own block styles.
	await expect(ghost(page).locator('.pm-doc > *')).toHaveText(['Tent', 'Poles', 'Pegs'])
	await expect(ghost(page).locator('.flat-list-item[data-depth="1"]')).toHaveCount(2)
	const g = (await ghost(page).boundingBox())!
	// Beside the pointer, a little to its right, and faded.
	expect(g.x).toBeGreaterThan(pointer.x)
	expect(g.x).toBeLessThan(pointer.x + 40)
	expect(Math.abs(g.y - pointer.y)).toBeLessThan(20)
	expect(Number(await ghost(page).locator('.pm-drag-ghost-body').evaluate((el) => getComputedStyle(el).opacity))).toBeLessThan(1)
	await expect(line(page)).toBeVisible()
	await expect(page.locator('.pm-doc > .pm-drag-source')).toHaveCount(3)
	// It follows the pointer.
	await page.mouse.move(pointer.x + 30, pointer.y + 4)
	await expect.poll(async () => (await ghost(page).boundingBox())!.x).toBeGreaterThan(g.x + 20)
	await page.mouse.up()
	await expect(ghost(page)).toHaveCount(0)
	await expect(page.locator('.pm-doc > .pm-drag-source')).toHaveCount(0)
	const after = await texts(page)
	expect(after.slice(after.indexOf('Tent'), after.indexOf('Tent') + 3)).toEqual(['Tent', 'Poles', 'Pegs'])
	expect(after.indexOf('Tent')).toBe(after.indexOf('A row takes its sub-rows with it.') + 1)
})

test('the ghost keeps a numbered list’s markers', async ({ page }) => {
	await open(page)
	await typeBelow(page, '1. One')
	await page.keyboard.press('Enter')
	await page.keyboard.press('Tab')
	await page.keyboard.type('One a')
	await pickUp(page, 'One')
	const first = (await blocks(page).first().boundingBox())!
	await page.mouse.move(first.x + 40, first.y + 4, { steps: 8 })
	await expect(ghost(page).locator('[data-ordinal]')).toHaveCount(2)
	expect(await ghost(page).locator('[data-ordinal]').evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.ordinal))).toEqual(['1', 'a'])
	expect(await ghost(page).locator('.flat-list-item').first().evaluate((el) => getComputedStyle(el, '::after').content)).toContain('1')
	await page.keyboard.press('Escape')
	await expect(ghost(page)).toHaveCount(0)
	await page.mouse.up()
})

test('moving sideways picks the depth: a row dragged right on its own place nests', async ({ page }) => {
	await open(page)
	const before = await texts(page)
	const grip = await pickUp(page, 'Stove')
	const stove = (await block(page, 'Stove').boundingBox())!
	// One indent (1.5rem) to the right, staying over Stove's own place.
	await page.mouse.move(grip.x + 26, stove.y + 4, { steps: 6 })
	await expect(line(page)).toBeVisible()
	const l = (await line(page).boundingBox())!
	const pegs = (await block(page, 'Pegs').boundingBox())!
	// The line starts where a depth-1 row does.
	expect(Math.abs(l.x - pegs.x)).toBeLessThan(4)
	await page.mouse.up()
	await expect(block(page, 'Stove')).toHaveAttribute('data-depth', '1')
	expect(await texts(page)).toEqual(before)
	// One undo puts it back.
	await page.keyboard.press('ControlOrMeta+z')
	await expect(block(page, 'Stove')).toHaveAttribute('data-depth', '0')
})

test('Alt duplicates: a + on the ghost, a copy where it lands, the original stays', async ({ page }) => {
	await open(page)
	const before = await texts(page)
	await pickUp(page, 'Stove')
	const last = (await blocks(page).last().boundingBox())!
	await page.keyboard.down('Alt')
	await page.mouse.move(last.x + 40, last.y + last.height + 10, { steps: 8 })
	await expect(ghost(page)).toHaveClass(/is-copy/)
	await page.mouse.up()
	await page.keyboard.up('Alt')
	await expect.poll(() => texts(page)).toEqual([...before, 'Stove'])
	await page.keyboard.press('ControlOrMeta+z')
	await expect.poll(() => texts(page)).toEqual(before)
})

test('a block dropped into a quote lands between its lines and the quote stays one quote', async ({ page }) => {
	await open(page)
	await typeBelow(page, '> First quoted')
	const quote = page.locator('.pm-doc > blockquote')
	await expect(quote).toHaveCount(1)
	await pickUp(page, 'Stove')
	const inner = (await quote.locator('> *').first().boundingBox())!
	await page.mouse.move(inner.x + 40, inner.y + inner.height * 0.8, { steps: 10 })
	await expect(line(page)).toBeVisible()
	await page.mouse.up()
	await expect(quote).toHaveCount(1)
	await expect(quote.locator('> *')).toHaveText(['First quoted', 'Stove'])
})

test('no grip tooltip pops up the moment the blocks land', async ({ page }) => {
	await open(page)
	await pickUp(page, 'Stove')
	await expect(page.locator('body')).toHaveClass(/drag-drop-active/)
	const target = (await block(page, 'A row takes').boundingBox())!
	await page.mouse.move(target.x + 8, target.y + target.height * 0.75, { steps: 6 })
	await page.mouse.up()
	// Tooltips rest for 400ms after a drop, then come back.
	await expect(page.locator('body')).toHaveClass(/drag-drop-active/)
	await expect(page.locator('body')).not.toHaveClass(/drag-drop-active/, { timeout: 2000 })
})

test('a tall drag is cut, its bottom faded, with a count of the blocks below the cut', async ({ page }) => {
	await open(page)
	await typeBelow(page, 'Row 1')
	for (let i = 2; i <= 12; i++) {
		await page.keyboard.press('Enter')
		await page.keyboard.type(`Row ${i}`)
	}
	// A box from the margin over every block.
	const first = (await blocks(page).first().boundingBox())!
	const last = (await blocks(page).last().boundingBox())!
	await page.mouse.move(first.x - 30, first.y + 2)
	await page.mouse.down()
	await page.mouse.move(first.x + 40, last.y + last.height / 2, { steps: 8 })
	await page.mouse.up()
	const count = await blocks(page).count()
	await expect(page.locator('.pm-doc > .pm-block-selected')).toHaveCount(count)
	await pickUp(page, 'Row 6')
	await page.mouse.move(first.x + 60, first.y + 4, { steps: 6 })
	await expect(ghost(page)).toHaveClass(/is-cut/)
	const body = (await ghost(page).locator('.pm-drag-ghost-body').boundingBox())!
	expect(body.height).toBeLessThanOrEqual(241)
	await expect(ghost(page).locator('.pm-drag-ghost-more')).toHaveText(/^\+\d+ more$/)
	await page.keyboard.press('Escape')
	await page.mouse.up()
	await expect(ghost(page)).toHaveCount(0)
})

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
