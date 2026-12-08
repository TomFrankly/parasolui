// The page's title and its text share the keyboard: Enter in the title starts the
// page, Down and Up cross between them at the same x, Backspace in an empty first block goes back
// to the title's end, and a paste of several lines into the title comes in as one. The title is
// PageShell's, so a data view's row page and the Pages section behave alike; this uses a row page.
import { expect, test, type Page } from '@playwright/test'

async function openRow(page: Page) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText('Feature list', { exact: true }).first().click()
	await page.getByTestId('list-item').nth(2).dblclick({ position: { x: 300, y: 30 } })
	await expect(page.getByTestId('item-page')).toBeVisible()
}
const title = (page: Page) => page.getByTestId('page-title')
const body = (page: Page) => page.locator('[data-testid="item-page"] .pm-doc')
/** The caret's x on screen (the title's caret measured by the editor's own mirror is the thing under test, so this reads the DOM selection). */
const editorCaretX = (page: Page) => page.evaluate(() => getSelection()!.getRangeAt(0).getBoundingClientRect().left)
const blockTexts = (page: Page) => body(page).locator(':scope > *').allInnerTexts()

test('Enter, Down, Up and Backspace move between the title and the page', async ({ page }) => {
	await openRow(page)
	await title(page).fill('Fill handle')
	// Enter at the title's end: the (empty) page takes the caret.
	await page.keyboard.press('Enter')
	await expect(body(page)).toBeFocused()
	await page.keyboard.type('Some notes about it')
	await page.keyboard.press('Enter')
	await page.keyboard.type('Second line')

	// Up from the first line goes to the title, at about the same x.
	await page.keyboard.press('ArrowUp')
	await page.keyboard.press('Home')
	for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
	const x = await editorCaretX(page)
	await page.keyboard.press('ArrowUp')
	await expect(title(page)).toBeFocused()
	const at = await title(page).evaluate((t: HTMLTextAreaElement) => t.selectionStart)
	expect(at).toBeGreaterThan(0)
	expect(at).toBeLessThan('Fill handle'.length)

	// Down from the title's last line goes back to the first line, at about the same x.
	await page.keyboard.press('ArrowDown')
	await expect(body(page)).toBeFocused()
	expect(Math.abs((await editorCaretX(page)) - x)).toBeLessThan(16)

	// Enter in the middle of the title: the rest starts the page.
	await title(page).click()
	await title(page).evaluate((t: HTMLTextAreaElement) => t.setSelectionRange(4, 4))
	await page.keyboard.press('Enter')
	await expect(title(page)).toHaveValue('Fill')
	await expect(body(page)).toBeFocused()
	expect((await blockTexts(page))[0]).toBe('handle')
	await expect(page.getByTestId('list-item').nth(2)).toContainText('Fill')

	// Backspace at the start of a first block with text stays; empty it and Backspace goes to the title's end.
	await page.keyboard.press('Backspace')
	await expect(body(page)).toBeFocused()
	for (let i = 0; i < 'handle'.length; i++) await page.keyboard.press('Delete')
	await page.keyboard.press('Backspace')
	await expect(title(page)).toBeFocused()
	expect(await title(page).evaluate((t: HTMLTextAreaElement) => [t.selectionStart, t.value.length])).toEqual([4, 4])
	expect((await blockTexts(page))[0]).toBe('Some notes about it')

	// Tab goes to the page's start; Escape leaves the title.
	await page.keyboard.press('Tab')
	await expect(body(page)).toBeFocused()
	await title(page).click()
	await page.keyboard.press('Escape')
	await expect(title(page)).not.toBeFocused()
})

test('a paste of several lines into the title comes in as one line', async ({ page }) => {
	await openRow(page)
	await title(page).fill('')
	await title(page).focus()
	await title(page).evaluate((t: HTMLTextAreaElement) => {
		const data = new DataTransfer()
		data.setData('text/plain', 'First line\nSecond line\n\nThird')
		t.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
	})
	await expect(title(page)).toHaveValue('First line Second line Third')
	await expect(page.getByTestId('list-item').nth(2)).toContainText('First line Second line Third')
})
