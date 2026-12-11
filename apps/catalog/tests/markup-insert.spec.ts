// Markup's Text tool: hovering the edge of a block of text shows the insert line, and its + adds an
// empty copy of the block there to type into, kept as a duplicate mark.
import { expect, test, type Page } from '@playwright/test'

async function textTool(page: Page) {
	await page.goto('/#/solo/part:markupmode')
	await page.getByTestId('markup-example-toggle').click()
	await page.getByTestId('markup-tool-text').click()
	return page.getByText('Every Monday you get a short email')
}

test('the + on a paragraph’s bottom edge adds a paragraph below to type in', async ({ page }) => {
	const para = await textTool(page)
	const r = (await para.boundingBox())!
	const plus = page.getByTestId('markup-insert-line')
	// The middle of its words: no line.
	await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
	await expect(plus).toBeHidden()
	await page.mouse.move(r.x + r.width / 2, r.y + r.height + 3)
	await expect(plus).toBeVisible()
	await expect(plus).toHaveAccessibleName('Add below')
	await plus.click()
	const editor = page.getByTestId('markup-editor')
	await expect(editor).toBeFocused()
	await expect(editor).toHaveValue('')
	await page.keyboard.type('It also lists what is due.')
	await page.keyboard.press('Enter')
	const added = page.locator('[data-markup-copy]')
	await expect(added).toHaveText('It also lists what is due.')
	// Right after the paragraph it copies, the same kind of part.
	expect(await added.evaluate((el) => [el.tagName, el.previousElementSibling?.textContent?.trim().slice(0, 18)])).toEqual(['P', 'Every Monday you g'])
	await page.getByTestId('markup-count').click()
	await expect(page.getByTestId('markup-list')).toContainText('+ “It also lists what is due.”')
})

test('the + on a top edge adds above; Esc on the blank part takes it away', async ({ page }) => {
	const para = await textTool(page)
	const r = (await para.boundingBox())!
	await page.mouse.move(r.x + 40, r.y - 3)
	const plus = page.getByTestId('markup-insert-line')
	await expect(plus).toHaveAccessibleName('Add above')
	await plus.click()
	const added = page.locator('[data-markup-copy]')
	await expect(added).toHaveCount(1)
	expect(await added.evaluate((el) => el.nextElementSibling?.textContent?.trim().slice(0, 18))).toBe('Every Monday you g')
	// While typing the line is hidden.
	await page.keyboard.type('x')
	await expect(plus).toBeHidden()
	await page.keyboard.press('Backspace')
	await page.keyboard.press('Escape')
	await expect(added).toHaveCount(0)
	await expect(page.getByTestId('markup-count')).toHaveText(/0/)
})

test('no line between inline parts or on Markup’s own toolbar', async ({ page }) => {
	await textTool(page)
	// The card's buttons sit side by side in a row: their edges get no line.
	const turnOn = page.getByRole('button', { name: 'Turn on' })
	const b = (await turnOn.boundingBox())!
	await page.mouse.move(b.x + b.width / 2, b.y - 2)
	await page.mouse.move(b.x + b.width / 2, b.y + b.height + 2)
	await expect(page.getByTestId('markup-insert-line')).toBeHidden()
	const bar = (await page.getByTestId('markup-toolbar').boundingBox())!
	await page.mouse.move(bar.x + 30, bar.y + 1)
	await expect(page.getByTestId('markup-insert-line')).toBeHidden()
})
