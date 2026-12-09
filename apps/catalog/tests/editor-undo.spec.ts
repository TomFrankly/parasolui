import { expect, test, type Page } from '@playwright/test'
import { fixmeKnown } from './fixme'

// Undo steps that need a real browser and real time: a pause ends a typing step, the / menu's
// pick is one step with its /query, Markdown marks typed for real, and where undo leaves the page.

const blocks = (page: Page) => page.locator('.pm-doc > *')
const block = (page: Page, text: string) => blocks(page).filter({ hasText: text }).first()

async function open(page: Page) {
	await page.goto('/#/solo/rule:81')
	await expect(page.locator('.pm-doc')).toBeVisible()
}

/** A new empty line after the block holding `text`, with the caret in it. */
async function newLineAfter(page: Page, text: string) {
	await block(page, text).click()
	await page.keyboard.press('End')
	await page.keyboard.press('Enter')
}

test('a pause ends a typing step; quick typing undoes 10 characters at a time', async ({ page }) => {
	await open(page)
	await newLineAfter(page, 'Stove')
	await page.keyboard.type('Hello')
	await page.waitForTimeout(700)
	await page.keyboard.type(' there')
	await page.keyboard.press('ControlOrMeta+z')
	await expect(block(page, 'Hello')).toHaveText('Hello')
	await page.keyboard.type(' abcdefghijklmn')
	await page.keyboard.press('ControlOrMeta+z')
	await expect(block(page, 'Hello')).toHaveText('Hello abcdefghi')
})

test('the / menu: from the / to the pick is one undo step', async ({ page }) => {
	await open(page)
	const quotes = await page.locator('.pm-doc blockquote').count()
	await newLineAfter(page, 'Stove')
	await page.keyboard.type('/quote')
	await expect(page.getByTestId('slash-menu')).toBeVisible()
	await page.waitForTimeout(700)
	await page.keyboard.press('Enter')
	await expect(page.locator('.pm-doc blockquote')).toHaveCount(quotes + 1)
	await page.keyboard.press('ControlOrMeta+z')
	await expect(page.locator('.pm-doc blockquote')).toHaveCount(quotes)
	await expect(page.locator('.pm-doc')).not.toContainText('/quote')
})

test('typed marks fire on the space, never in a URL, and Backspace takes one back', async ({ page }) => {
	await open(page)
	await newLineAfter(page, 'Stove')
	await page.keyboard.type('a **bold** and https://x.com/*a* ')
	const line = block(page, 'and https')
	await expect(line.locator('strong')).toHaveText('bold')
	await expect(line.locator('em')).toHaveCount(0)
	await expect(line).toContainText('https://x.com/*a*')
	await page.keyboard.type('*it* ')
	await expect(line.locator('em')).toHaveText('it')
	await page.keyboard.press('Backspace')
	await expect(line.locator('em')).toHaveCount(0)
	await expect(line).toContainText('*it* ')
})

test('undo leaves the page where it is when the change is on screen', async ({ page }) => {
	await page.setViewportSize({ width: 1000, height: 360 })
	await open(page)
	await block(page, 'Stove').click()
	await page.keyboard.press('End')
	await page.keyboard.type('!')
	// Typing scrolls the caret into view, smoothly here: let it settle first.
	await page.waitForTimeout(600)
	const before = await scrollOf(page)
	await page.keyboard.press('ControlOrMeta+z')
	await expect(block(page, 'Stove')).not.toContainText('!')
	await page.waitForTimeout(300)
	expect(await scrollOf(page)).toBe(before)
})

test('undo of a change off screen jumps to it, the caret 30% in from the edge', async ({ page }) => {
	await page.setViewportSize({ width: 1000, height: 160 })
	await open(page)
	await block(page, 'Stove').click()
	await page.keyboard.press('End')
	await page.keyboard.type('!')
	await page.waitForTimeout(600)
	// Scroll back to the top: the change is below the visible part now.
	await page.evaluate(() => {
		const doc = document.querySelector('.pm-doc')!
		for (let el: HTMLElement | null = doc.parentElement; el; el = el.parentElement) {
			const y = getComputedStyle(el).overflowY
			if ((y === 'auto' || y === 'scroll') && el.scrollHeight > el.clientHeight) return el.scrollTo({ top: 0, behavior: 'instant' })
		}
	})
	await expect(block(page, 'Stove')).not.toBeInViewport()
	await page.keyboard.press('ControlOrMeta+z')
	await expect(block(page, 'Stove')).not.toContainText('!')
	const { caret, bottom, height } = await page.evaluate(() => {
		const rect = window.getSelection()!.getRangeAt(0).getBoundingClientRect()
		const doc = document.querySelector('.pm-doc')!
		for (let el: HTMLElement | null = doc.parentElement; el; el = el.parentElement) {
			const y = getComputedStyle(el).overflowY
			if ((y === 'auto' || y === 'scroll') && el.scrollHeight > el.clientHeight) {
				const box = el.getBoundingClientRect()
				return { caret: rect.bottom, bottom: box.top + el.clientHeight, height: el.clientHeight }
			}
		}
		throw new Error('nothing scrolls')
	})
	// 30% up from the bottom edge, not pinned to it as scrollIntoView leaves it.
	expect(Math.abs(bottom - caret - height * 0.3)).toBeLessThanOrEqual(4)
})

async function scrollOf(page: Page) {
	return page.evaluate(() => {
		const doc = document.querySelector('.pm-doc')!
		for (let el: HTMLElement | null = doc.parentElement; el; el = el.parentElement) {
			const y = getComputedStyle(el).overflowY
			if ((y === 'auto' || y === 'scroll') && el.scrollHeight > el.clientHeight) return el.scrollTop
		}
		return window.scrollY
	})
}

// The undo router. ⌘Z with focus outside the page (the theme switcher) still undoes the
// page's last change, and the caret goes back to it, as Notion does.
test('⌘Z after picking a theme undoes the block color, from outside the page', async ({ page }) => {
	await page.goto('/#/pages/wiki')
	const target = block(page, 'A wiki of ')
	await expect(target).toBeVisible()
	const box = (await target.boundingBox())!
	await page.mouse.move(box.x + 8, box.y + box.height / 2)
	await page.getByTestId('block-grip').click()
	await page.getByTestId('block-color').click()
	await page.getByTestId('block-color-background-red').click()
	await expect(target).toHaveAttribute('data-block-color', 'red_background')
	await page.getByRole('button', { name: 'Theme', exact: true }).click()
	await page.getByText('Sepia', { exact: true }).click()
	await page.keyboard.press('Escape')
	await expect(page.locator('.pm-doc')).not.toBeFocused()
	await page.keyboard.press('ControlOrMeta+z')
	await expect(target).not.toHaveAttribute('data-block-color')
	await expect(page.locator('.pm-doc')).toBeFocused()
	// The theme isn't an undo step in the catalog: it stays.
	expect(await page.evaluate(() => localStorage.getItem('parasol-catalog:theme'))).toContain('sepia')
	await page.locator('body').click({ position: { x: 600, y: 5 } })
	await page.keyboard.press('ControlOrMeta+Shift+z')
	await expect(target).toHaveAttribute('data-block-color', 'red_background')
})

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
