import { expect, test, type Page } from '@playwright/test'

// The page editor's lists, Enter and Backspace where they need a real browser (rule 81's example):
// a press below the last block, grips at a row's depth, the checked to-do's colours.

const blocks = (page: Page) => page.locator('.pm-doc > *')
const texts = (page: Page) => blocks(page).evaluateAll((els) => els.map((el) => (el.textContent ?? '').trim()))
const block = (page: Page, text: string) => blocks(page).filter({ hasText: text }).first()

async function open(page: Page) {
	await page.goto('/#/solo/rule:81')
	await expect(page.locator('.pm-doc')).toBeVisible()
}

/** Presses just under the page's last block. */
async function pressBelow(page: Page) {
	const doc = (await page.locator('.pm-doc').boundingBox())!
	const last = (await blocks(page).last().boundingBox())!
	await page.mouse.click(doc.x + doc.width / 2, last.y + last.height + 12)
}

test('a press below the last block types on a new line there, and again uses that empty line', async ({ page }) => {
	await open(page)
	const before = await texts(page)
	await pressBelow(page)
	await expect(blocks(page)).toHaveCount(before.length + 1)
	// A second press keeps the empty line instead of adding another.
	await pressBelow(page)
	await expect(blocks(page)).toHaveCount(before.length + 1)
	await page.keyboard.type('At the end')
	await expect.poll(() => texts(page)).toEqual([...before, 'At the end'])
})

test('a nested row’s grip sits beside its marker, not at the page’s edge', async ({ page }) => {
	await open(page)
	const gripX = async (text: string) => {
		const box = (await block(page, text).boundingBox())!
		await page.mouse.move(box.x + 30, box.y + box.height / 2)
		const grip = page.getByTestId('block-grip')
		await expect(grip).toBeVisible()
		await expect.poll(async () => (await grip.boundingBox())!.y).toBeGreaterThan(box.y - 8)
		return (await grip.boundingBox())!.x
	}
	const top = await gripX('Tent')
	const nested = await gripX('Poles')
	expect(nested).toBeGreaterThan(top + 12)
})

test('after Tab and Shift+Tab the grip stays level with the block’s first line', async ({ page }) => {
	await open(page)
	const grip = page.getByTestId('block-grip')
	const row = block(page, 'A row takes')
	await row.click()
	await page.keyboard.press('End')
	// Level: the grip's middle on the middle of the block's first line.
	const level = async () => {
		const [g, line] = await Promise.all([grip.boundingBox(), row.evaluate((el) => {
			const r = el.getBoundingClientRect()
			return r.top + parseFloat(getComputedStyle(el).lineHeight) / 2
		})])
		return Math.abs(g!.y + g!.height / 2 - line)
	}
	await expect(grip).toBeVisible()
	expect(await level()).toBeLessThan(2)
	// Nested under the row above, it moves up to sit closer to it: the grip comes with it, in the same frame.
	await page.keyboard.press('Tab')
	await expect(row).toHaveClass(/pm-after-row/)
	expect(await level()).toBeLessThan(2)
	await page.keyboard.press('Shift+Tab')
	await expect(row).not.toHaveClass(/pm-after-row/)
	expect(await level()).toBeLessThan(2)
})

test('a checked to-do’s box is --primary and its tick --primary-foreground; ⌘Enter toggles it', async ({ page }) => {
	await open(page)
	await pressBelow(page)
	await page.keyboard.type('[x] Packed')
	const row = page.locator('.pm-doc > .flat-list-item[data-kind="todo"]')
	await expect(row).toHaveAttribute('data-checked', 'true')
	const colours = await row.evaluate((el) => {
		const probe = document.createElement('span')
		el.append(probe)
		const resolve = (v: string) => ((probe.style.color = `var(${v})`), getComputedStyle(probe).color)
		const out = {
			box: getComputedStyle(el, '::after').backgroundColor,
			tick: getComputedStyle(el, '::before').backgroundColor,
			primary: resolve('--primary'),
			foreground: resolve('--primary-foreground'),
		}
		probe.remove()
		return out
	})
	expect(colours.box).toBe(colours.primary)
	expect(colours.tick).toBe(colours.foreground)
	await page.keyboard.press('ControlOrMeta+Enter')
	await expect(row).toHaveAttribute('data-checked', 'false')
	await page.keyboard.press('ControlOrMeta+Enter')
	await expect(row).toHaveAttribute('data-checked', 'true')
})
