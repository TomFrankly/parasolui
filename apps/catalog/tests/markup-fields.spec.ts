// Markup mode's popover fields grow with their text to a cap, then scroll inside: a long note,
// tooltip or Inspect field never pushes its popover past the window, and Save stays clickable.
import { expect, test, type Locator, type Page } from '@playwright/test'

const LONG = Array.from({ length: 60 }, (_, i) => `Line ${i + 1} of a long note`).join('\n')
const EDGE = 8

test.use({ viewport: { width: 900, height: 600 } })

async function open(page: Page, tool: string) {
	await page.goto('/#/solo/part:markupmode')
	await page.getByTestId('markup-example-toggle').click()
	await page.getByTestId(`markup-tool-${tool}`).click()
}

/** The card's paragraph, scrolled to the foot of the window so its popover has little room below. */
async function paragraphNearFoot(page: Page) {
	const p = page.getByText('Every Monday you get a short email')
	await p.evaluate((el) => el.scrollIntoView({ block: 'end' }))
	return p
}

async function inWindow(page: Page, box: Locator) {
	const r = (await box.boundingBox())!
	const vh = page.viewportSize()!.height
	const vw = page.viewportSize()!.width
	expect(r.y).toBeGreaterThanOrEqual(EDGE - 1)
	expect(r.y + r.height).toBeLessThanOrEqual(vh - EDGE + 1)
	expect(r.x).toBeGreaterThanOrEqual(0)
	expect(r.x + r.width).toBeLessThanOrEqual(vw)
}

const scrollsInside = (field: Locator) => field.evaluate((el) => el.scrollHeight > el.clientHeight + 1)

test('a 60-line note keeps the Note popover in the window, Save clickable', async ({ page }) => {
	await open(page, 'note')
	await (await paragraphNearFoot(page)).click()
	const panel = page.getByTestId('markup-note')
	const field = panel.getByRole('textbox', { name: 'Note' })
	await field.fill(LONG)
	await expect.poll(() => scrollsInside(field)).toBe(true)
	await inWindow(page, panel)
	await page.getByTestId('markup-note-save').click()
	await expect(panel).toBeHidden()
})

test('a 60-line tooltip keeps its editor in the window', async ({ page }) => {
	await open(page, 'tips')
	await page.getByTestId('markup-tip').first().click()
	const editor = page.getByTestId('markup-tip-editor')
	const field = editor.getByRole('textbox', { name: 'Tooltip text' })
	await field.fill(LONG)
	await expect.poll(() => scrollsInside(field)).toBe(true)
	await inWindow(page, editor)
	await expect(editor.getByRole('button', { name: 'Add a note to this tooltip' })).toBeInViewport()
})

test('a 60-line Inspect field keeps the Inspect popover in the window', async ({ page }) => {
	await open(page, 'inspect')
	await (await paragraphNearFoot(page)).click()
	const panel = page.getByTestId('markup-inspect')
	const field = panel.getByRole('textbox').first()
	await field.fill(LONG)
	await expect.poll(() => scrollsInside(field)).toBe(true)
	await inWindow(page, panel)
	await expect(panel.getByRole('button', { name: 'Close' })).toBeInViewport()
})

test('typing 60 lines over a part in place scrolls inside the editor, in the window', async ({ page }) => {
	await open(page, 'text')
	await (await paragraphNearFoot(page)).click()
	const editor = page.getByTestId('markup-editor')
	await editor.fill(LONG)
	await expect.poll(() => scrollsInside(editor)).toBe(true)
	await inWindow(page, editor)
})
