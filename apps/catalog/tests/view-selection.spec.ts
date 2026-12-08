// The app's actions on a view's selection (ViewHost's selection()) and one action writing two
// sources as one undo step (transactAll), on the ViewHost example: a gallery visit and its Journal.
import { expect, test, type Page } from '@playwright/test'

async function open(page: Page) {
	await page.goto('/#/solo/part:viewhost')
	await expect(page.getByTestId('visit-view').getByTestId('table')).toBeVisible()
}
const workRow = (page: Page, n: number) => page.getByTestId('visit-view').locator('[data-row-id]').nth(n)
const journalRows = (page: Page) => page.getByTestId('journal-view').locator('[data-row-id]')
const seenBox = (page: Page, n: number) => workRow(page, n).getByRole('checkbox').last()

test("an app action acts on the view's selected rows, and on the row the keys are on", async ({ page }) => {
	await open(page)
	const mark = page.getByTestId('mark-seen')
	await expect(mark).toBeDisabled()

	// Rows picked in the gutter: the action names how many and acts on each.
	const pick = page.getByTestId('visit-view').getByTestId('row-pick')
	await pick.nth(0).click()
	await pick.nth(2).click({ modifiers: ['Shift'] })
	await expect(page.getByTestId('selection-said')).toHaveText('3 selected')
	await expect(mark).toHaveText('Mark 3 seen')
	await mark.click()
	for (const n of [0, 1, 2]) await expect(seenBox(page, n)).toHaveAttribute('aria-checked', 'true')
	await expect(seenBox(page, 3)).toHaveAttribute('aria-checked', 'false')
	await expect(journalRows(page)).toHaveCount(3)
	await expect(mark).toHaveText('Mark 3 not seen')

	// A value picked in the table: the cursor is its row.
	await workRow(page, 3).getByTestId('cell').first().click()
	await expect(page.getByTestId('selection-said')).toHaveText('On The Harvesters')
	await expect(mark).toHaveText('Mark seen')
	await mark.click()
	await expect(seenBox(page, 3)).toHaveAttribute('aria-checked', 'true')
	await expect(journalRows(page)).toHaveCount(4)
	await expect(journalRows(page).last()).toContainText('Saw The Harvesters')
})

test('⌘Z in either view undoes the mark and its Journal entries together, and ⇧⌘Z redoes them', async ({ page }) => {
	await open(page)
	const pick = page.getByTestId('visit-view').getByTestId('row-pick')
	await pick.nth(0).click()
	await pick.nth(1).click({ modifiers: ['Shift'] })
	await page.getByTestId('mark-seen').click()
	await expect(journalRows(page)).toHaveCount(2)

	// The action puts focus back in the Visit view, so ⌘Z works at once.
	await page.keyboard.press('ControlOrMeta+z')
	await expect(journalRows(page)).toHaveCount(0)
	await expect(seenBox(page, 0)).toHaveAttribute('aria-checked', 'false')
	await expect(seenBox(page, 1)).toHaveAttribute('aria-checked', 'false')

	await page.keyboard.press('ControlOrMeta+Shift+z')
	await expect(journalRows(page)).toHaveCount(2)
	await expect(seenBox(page, 0)).toHaveAttribute('aria-checked', 'true')

	// From the Journal's side: its ⌘Z takes back the Visit's part too.
	await journalRows(page).first().click({ modifiers: ['ControlOrMeta'] })
	await page.keyboard.press('Escape')
	await page.keyboard.press('ControlOrMeta+z')
	await expect(journalRows(page)).toHaveCount(0)
	await expect(seenBox(page, 0)).toHaveAttribute('aria-checked', 'false')
	await expect(seenBox(page, 1)).toHaveAttribute('aria-checked', 'false')
})

test("ticking Seen in the table writes the Journal entry too, in that edit's undo step (followWrites)", async ({ page }) => {
	await open(page)
	await seenBox(page, 3).click()
	await expect(seenBox(page, 3)).toHaveAttribute('aria-checked', 'true')
	await expect(journalRows(page)).toHaveCount(1)
	await expect(journalRows(page).first()).toContainText('Saw The Harvesters')
	await page.keyboard.press('ControlOrMeta+z')
	await expect(seenBox(page, 3)).toHaveAttribute('aria-checked', 'false')
	await expect(journalRows(page)).toHaveCount(0)
	await page.keyboard.press('ControlOrMeta+Shift+z')
	await expect(journalRows(page)).toHaveCount(1)
	// Unticking writes no entry.
	await seenBox(page, 3).click()
	await expect(journalRows(page)).toHaveCount(1)
})
