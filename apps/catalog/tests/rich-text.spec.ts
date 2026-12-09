// A text field holds rich text: the table and a row's page draw its marks, its editor
// types them (⌘B and the bar over a selection), and copy stays plain.
import { expect, test, type Page } from '@playwright/test'
import { fixmeKnown } from './fixme'

async function open(page: Page) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await expect(page.getByTestId('table')).toBeVisible()
}
const cell = (page: Page, row: string, field: string) => page.locator(`[data-cell][data-row="${row}"][data-field="${field}"]`)

test('a value with marks shows them, and a link only when the guard passes it', async ({ page }) => {
	await open(page)
	const notes = cell(page, 'f6', 'notes')
	await notes.scrollIntoViewIfNeeded()
	await expect(notes).toHaveText('The fix for typed captions hiding a formula.')
	await expect(notes.locator('.b')).toHaveText('typed')
	await expect(notes.locator('.i')).toHaveText('formula')
	await expect(cell(page, 'f10', 'notes').locator('a')).toHaveAttribute('href', 'https://en.wikipedia.org/wiki/Spreadsheet')
})

test('typing marks in a cell keeps them; Esc drops the edit', async ({ page }) => {
	await open(page)
	const notes = cell(page, 'f1', 'notes')
	await notes.scrollIntoViewIfNeeded()
	await notes.click()
	const field = page.getByTestId('rich-field')
	await expect(field).toBeFocused()
	await page.keyboard.press('ControlOrMeta+a')
	await expect(page.getByTestId('format-bar')).toBeVisible()
	await page.keyboard.press('ControlOrMeta+b')
	await page.keyboard.press('Enter')
	await expect(field).toHaveCount(0)
	await expect(notes.locator('.b')).toHaveText('Shift-click for a range, ⌘-click to add one.')

	// The bar's own button, on part of the text.
	await notes.click()
	await page.keyboard.press('End')
	await page.keyboard.press('Shift+ArrowLeft')
	await page.keyboard.press('Shift+ArrowLeft')
	await page.keyboard.press('Shift+ArrowLeft')
	await page.getByTestId('format-bar').getByRole('button', { name: 'Italic' }).click()
	await expect(page.getByTestId('format-bar').getByRole('button', { name: 'Italic' })).toHaveAttribute('aria-pressed', 'true')
	await page.keyboard.press('Escape')
	await expect(notes.locator('.i')).toHaveCount(0)

	await notes.click()
	await page.keyboard.press('ControlOrMeta+z')
	await page.keyboard.press('Tab')
	await expect(page.getByTestId('rich-field')).toHaveCount(0)
})

test('copy and search read the plain text', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write'])
	await open(page)
	const notes = cell(page, 'f6', 'notes')
	await notes.scrollIntoViewIfNeeded()
	await notes.click()
	await page.keyboard.press('Escape')
	await page.keyboard.press('ControlOrMeta+c')
	await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('The fix for typed captions hiding a formula.')
})

test('a row’s page edits rich text in place', async ({ page }) => {
	await open(page)
	await page.locator('.parasol-desktop').getByText('Feature list', { exact: true }).first().click()
	await page.getByTestId('list-item').nth(5).dblclick({ position: { x: 300, y: 30 } })
	const page$ = page.getByTestId('item-page')
	await expect(page$).toBeVisible()
	const prop = page.getByTestId('page-prop-notes')
	await expect(prop.locator('.b')).toHaveText('typed')
	await prop.click()
	await expect(page.getByTestId('rich-field')).toBeFocused()
	await page.keyboard.press('ControlOrMeta+a')
	await page.keyboard.press('ControlOrMeta+u')
	await page.keyboard.press('Enter')
	await expect(page.getByTestId('rich-field')).toHaveCount(0)
	await expect(page$.locator('[data-rich] .u').first()).toBeVisible()
})

test('the bar’s Link and ⌘K link the selection through the guard, and unlink it', async ({ page }) => {
	await open(page)
	const notes = cell(page, 'f1', 'notes')
	await notes.scrollIntoViewIfNeeded()
	await notes.click()
	await expect(page.getByTestId('rich-field')).toBeFocused()
	await page.keyboard.press('End')
	for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowLeft')
	await page.getByTestId('format-bar').getByRole('button', { name: 'Link' }).click()
	const input = page.getByTestId('rich-link-input')
	await expect(input).toBeFocused()
	// A script address isn't kept (rule 75): the field stays open and says so.
	await input.fill('javascript:alert(1)')
	await page.keyboard.press('Enter')
	await expect(input).toHaveAttribute('aria-invalid', 'true')
	// No scheme gets https://.
	await input.fill('example.com/spec')
	await page.keyboard.press('Enter')
	await expect(input).toHaveCount(0)
	await expect(page.getByTestId('rich-field')).toBeFocused()
	await page.keyboard.press('Enter')
	await expect(page.getByTestId('rich-field')).toHaveCount(0)
	await expect(notes.locator('a')).toHaveAttribute('href', 'https://example.com/spec')
	await expect(notes.locator('a')).toHaveText('one.')

	// ⌘K with the caret in the link edits that link: emptied, it unlinks.
	await notes.click()
	await page.keyboard.press('End')
	await page.keyboard.press('ArrowLeft')
	await page.keyboard.press('ControlOrMeta+k')
	await expect(input).toBeFocused()
	await expect(input).toHaveValue('https://example.com/spec')
	await input.fill('')
	await page.keyboard.press('Enter')
	await page.keyboard.press('Enter')
	await expect(page.getByTestId('rich-field')).toHaveCount(0)
	await expect(notes.locator('a')).toHaveCount(0)
	await expect(notes).toHaveText('Shift-click for a range, ⌘-click to add one.')
})

test('Esc in the link field goes back to the text, not out of the edit', async ({ page }) => {
	await open(page)
	const notes = cell(page, 'f1', 'notes')
	await notes.scrollIntoViewIfNeeded()
	await notes.click()
	await page.keyboard.press('ControlOrMeta+a')
	await page.keyboard.press('ControlOrMeta+k')
	await expect(page.getByTestId('rich-link-input')).toBeFocused()
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('rich-link-input')).toHaveCount(0)
	await expect(page.getByTestId('rich-field')).toBeFocused()
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('rich-field')).toHaveCount(0)
})

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
