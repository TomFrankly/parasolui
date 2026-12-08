// ↑ ↓ from a selected picture or page block in a real browser. Between two blocks that
// hold no text (two pictures, two page blocks) Chrome can't keep the DOM selection ProseMirror gives
// a selected block: a key pressed there finds it reset to the page's start, and the editor used to
// read that as the caret, so ↓ jumped to the top. jsdom has no such reset; the arrows' moves
// themselves are in packages/editor/src/behaviour/arrows.test.ts. Needs the museum data
// (MUSEUM_DIR); without it they're skipped.
import { expect, test, type Page } from '@playwright/test'

async function open(page: Page, id: string) {
	await page.goto(`/#/pages/${id}`)
	await page.evaluate(() => {
		for (const k of Object.keys(localStorage)) if (k.startsWith('parasol-catalog:page')) localStorage.removeItem(k)
	})
	await page.reload()
	const ready = await Promise.race([
		page.getByTestId('page-editor').waitFor().then(() => true),
		page.getByText('The museum data isn’t on this computer').waitFor().then(() => false),
	])
	test.skip(!ready, 'no museum data')
}

const blocks = (page: Page) => page.getByTestId('page-editor').locator('.ProseMirror > *')

/**
 * Where the selection is, by top-level block: `node 3` when the fourth block is selected whole,
 * `text 5@0` for a caret in the sixth block, at its text's offset.
 */
const where = (page: Page) =>
	page.evaluate(() => {
		const pm = document.querySelector('[data-testid="page-editor"] .ProseMirror')!
		const sel = getSelection()!
		const kids = [...pm.children]
		if (sel.anchorNode === pm && sel.focusNode === pm && sel.focusOffset === sel.anchorOffset + 1) return `node ${sel.anchorOffset}`
		const index = kids.findIndex((k) => k.contains(sel.anchorNode))
		if (!sel.isCollapsed || index < 0) return 'other'
		const range = document.createRange()
		range.setStart(kids[index], 0)
		range.setEnd(sel.anchorNode!, sel.anchorOffset)
		return `text ${index}@${range.toString().length}`
	})

test('↓ ↑ from a picture between pictures: the next picture, the text after them, and back', async ({ page }) => {
	await open(page, 'media')
	const pictures = blocks(page).filter({ has: page.locator('.ref-picture-frame') })
	const second = await pictures.nth(1).evaluate((el) => [...el.parentElement!.children].indexOf(el))
	expect(await pictures.nth(2).evaluate((el) => [...el.parentElement!.children].indexOf(el))).toBe(second + 1)
	await pictures.nth(1).locator('img').click()
	await expect.poll(() => where(page)).toBe(`node ${second}`)
	// A moment, so the key isn't the click's (Chrome resets the selection on the next key, not at once).
	await page.waitForTimeout(300)
	await page.keyboard.press('ArrowDown')
	await expect.poll(() => where(page)).toBe(`node ${second + 1}`)
	await page.waitForTimeout(300)
	await page.keyboard.press('ArrowDown')
	// The heading after the third picture: the caret at its start.
	await expect.poll(() => where(page)).toBe(`text ${second + 2}@0`)
	await page.keyboard.press('ArrowUp')
	await expect.poll(() => where(page)).toBe(`node ${second + 1}`)
	await page.waitForTimeout(300)
	await page.keyboard.press('ArrowUp')
	await expect.poll(() => where(page)).toBe(`node ${second}`)
	// The picture shows it is selected.
	await expect(pictures.nth(1)).toHaveClass(/is-selected/)
})

test('a key that does nothing leaves a picture between pictures selected', async ({ page }) => {
	await open(page, 'media')
	const pictures = blocks(page).filter({ has: page.locator('.ref-picture-frame') })
	const second = await pictures.nth(1).evaluate((el) => [...el.parentElement!.children].indexOf(el))
	await pictures.nth(1).locator('img').click()
	await page.waitForTimeout(300)
	await page.keyboard.press('Shift')
	await page.waitForTimeout(100)
	expect(await where(page)).toBe(`node ${second}`)
	await expect(pictures.nth(1)).toHaveClass(/is-selected/)
})

test('↓ ↑ through page blocks: one block at a time, then back to the heading above them', async ({ page }) => {
	await open(page, 'wiki')
	await expect(page.getByTestId('page-editor').locator('.ProseMirror > .pm-page').first()).toBeVisible()
	const first = await blocks(page).evaluateAll((els) => els.findIndex((el) => el.classList.contains('pm-page')))
	const heading = blocks(page).nth(first - 1)
	// The caret at the end of the heading above the page blocks.
	await heading.click()
	await page.keyboard.press('End')
	await expect.poll(() => where(page)).toMatch(new RegExp(`^text ${first - 1}@`))
	for (let i = 0; i < 3; i++) {
		await page.keyboard.press('ArrowDown')
		await expect.poll(() => where(page)).toBe(`node ${first + i}`)
		await page.waitForTimeout(100)
	}
	for (let i = 1; i >= 0; i--) {
		await page.keyboard.press('ArrowUp')
		await expect.poll(() => where(page)).toBe(`node ${first + i}`)
		await page.waitForTimeout(100)
	}
	await page.keyboard.press('ArrowUp')
	await expect.poll(() => where(page)).toMatch(new RegExp(`^text ${first - 1}@`))
	// Nothing was opened.
	await expect(page).toHaveURL(/#\/pages\/wiki$/)
})
