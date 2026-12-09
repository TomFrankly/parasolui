import { expect, test, type Page } from '@playwright/test'
import { fixmeKnown } from './fixme'

// The format bar in a real browser: it waits for the selection to settle (never while the
// mouse is down, 200ms after it comes up), pressing its buttons keeps the selection, a mark shows
// as on only when all of the selection has it, the link field fills in https://, and the colour
// panel and the block menu's Colour colour text and blocks with theme colours.

const block = (page: Page, text: string) => page.locator('.pm-doc > *').filter({ hasText: text }).first()
const bar = (page: Page) => page.getByTestId('format-bar')

async function open(page: Page) {
	await page.goto('/#/solo/rule:81')
	await expect(page.locator('.pm-doc')).toBeVisible()
}

/** Drags across a block's first line, from `a` to `b` (fractions of its width); returns when the mouse is up. */
async function dragAcross(page: Page, text: string, a = 0.05, b = 0.4, hold?: () => Promise<void>) {
	const box = (await block(page, text).boundingBox())!
	const y = box.y + 10
	await page.mouse.move(box.x + box.width * a, y)
	await page.mouse.down()
	await page.mouse.move(box.x + box.width * b, y, { steps: 6 })
	await hold?.()
	await page.mouse.up()
}

/** Double-clicks a word in the page, which selects it. */
async function pickWord(page: Page, word: string) {
	const at = await page.locator('.pm-doc').evaluate((root, w) => {
		const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const i = n.textContent!.search(new RegExp(`\\b${w}\\b`))
			if (i < 0) continue
			const range = document.createRange()
			range.setStart(n, i)
			range.setEnd(n, i + w.length)
			const r = range.getBoundingClientRect()
			return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
		}
		return null
	}, word)
	await page.mouse.dblclick(at!.x, at!.y)
	await expect.poll(() => selected(page)).toBe(word)
}

const selected = (page: Page) => page.evaluate(() => getSelection()?.toString() ?? '')

test('the bar waits: not while the mouse is down, then about 200ms after it comes up', async ({ page }) => {
	await open(page)
	await dragAcross(page, 'Start a drag', 0.05, 0.4, async () => {
		await page.waitForTimeout(400)
		await expect(bar(page)).toBeHidden()
	})
	const up = Date.now()
	await expect(bar(page)).toBeHidden()
	await expect(bar(page)).toBeVisible()
	expect(Date.now() - up).toBeGreaterThanOrEqual(150)
})

test('pressing Bold keeps the selection, and the bar shows it on only when all of it is bold (Bifocal #89)', async ({ page }) => {
	await open(page)
	await pickWord(page, 'margin')
	await expect(bar(page)).toBeVisible()
	const word = 'margin'
	const bold = bar(page).getByRole('button', { name: 'Bold', exact: true })
	await expect(bold).toHaveAttribute('aria-pressed', 'false')
	await bold.click()
	await expect(bold).toHaveAttribute('aria-pressed', 'true')
	expect(await selected(page)).toBe(word)
	await expect(bar(page)).toBeVisible()
	// Widen the selection over plain text: part bold, so Bold isn't shown on.
	await page.keyboard.press('Shift+ArrowRight')
	await page.keyboard.press('Shift+ArrowRight')
	await expect(bold).toHaveAttribute('aria-pressed', 'false')
	await bold.click()
	await expect(bold).toHaveAttribute('aria-pressed', 'true')
})

test('typing example.com in the link field makes https://example.com', async ({ page }) => {
	await open(page)
	await pickWord(page, 'margin')
	await bar(page).getByRole('button', { name: 'Link', exact: true }).click()
	await page.keyboard.type('example.com')
	await page.keyboard.press('Enter')
	await expect(block(page, 'Start a drag').locator('a')).toHaveAttribute('href', 'https://example.com')
})

test('the color panel colors text and highlights it, one color at a time, and keeps the selection', async ({ page }) => {
	await open(page)
	await pickWord(page, 'margin')
	const word = 'margin'
	await bar(page).getByRole('button', { name: 'Color', exact: true }).click()
	const panel = page.getByTestId('color-panel')
	await expect(panel).toBeVisible()
	await panel.getByRole('button', { name: 'Red text' }).click()
	await expect(panel).toBeHidden()
	expect(await selected(page)).toBe(word)
	const red = block(page, 'Start a drag').locator('[data-text-color="red"]')
	await expect(red).toHaveText(word)
	// Another colour replaces it.
	await bar(page).getByRole('button', { name: 'Color', exact: true }).click()
	await expect(panel.getByRole('button', { name: 'Red text' })).toHaveAttribute('aria-pressed', 'true')
	await panel.getByRole('button', { name: 'Blue text' }).click()
	await expect(red).toHaveCount(0)
	await expect(block(page, 'Start a drag').locator('[data-text-color="blue"]')).toHaveText(word)
	// A highlight sits with it; Esc closes the panel and leaves the bar.
	await bar(page).getByRole('button', { name: 'Color', exact: true }).click()
	await panel.getByRole('button', { name: 'Yellow highlight' }).click()
	await expect(block(page, 'Start a drag').locator('mark[data-highlight="yellow"]')).toHaveText(word)
	await bar(page).getByRole('button', { name: 'Color', exact: true }).click()
	await page.keyboard.press('Escape')
	await expect(panel).toBeHidden()
	await expect(bar(page)).toBeVisible()
	// Undo takes the highlight off in one step.
	await page.keyboard.press('ControlOrMeta+z')
	await expect(block(page, 'Start a drag').locator('mark')).toHaveCount(0)
	await expect(block(page, 'Start a drag').locator('[data-text-color="blue"]')).toHaveCount(1)
})

test('colours follow the theme: dark mode draws them lighter', async ({ page }) => {
	await open(page)
	await pickWord(page, 'margin')
	await bar(page).getByRole('button', { name: 'Color', exact: true }).click()
	await page.getByTestId('color-panel').getByRole('button', { name: 'Red text' }).click()
	const red = block(page, 'Start a drag').locator('[data-text-color="red"]')
	const lightness = () => red.evaluate((el) => getComputedStyle(el).color)
	const light = await lightness()
	await page.evaluate(() => document.documentElement.classList.add('dark-mode', 'dark'))
	await expect.poll(lightness).not.toBe(light)
})

test('the block menu’s Color gives a block a text color or a background, one replacing the other', async ({ page }) => {
	await open(page)
	const target = block(page, 'Stove')
	const box = (await target.boundingBox())!
	await page.mouse.move(box.x + 8, box.y + box.height / 2)
	await page.getByTestId('block-grip').click()
	await page.getByTestId('block-color').click()
	await page.getByTestId('block-color-text-green').click()
	await expect(target).toHaveAttribute('data-block-color', 'green')
	await page.mouse.move(box.x + 8, box.y + box.height / 2)
	await page.getByTestId('block-grip').click()
	await page.getByTestId('block-color').click()
	await page.getByTestId('block-color-background-blue').click()
	await expect(target).toHaveAttribute('data-block-color', 'blue_background')
	expect(await target.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)')
})

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
