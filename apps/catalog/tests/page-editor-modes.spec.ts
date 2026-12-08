import { expect, test } from '@playwright/test'

// PageEditor's read-only, section and undo history, through the catalog's demo.
const open = async (page: import('@playwright/test').Page) => {
	await page.goto('/#/solo/part:pageeditor')
	const demo = page.getByTestId('page-editor-demo')
	const doc = demo.locator('.ProseMirror')
	await expect(doc).toContainText('Call me Ishmael')
	return { demo, doc }
}
const actions = (demo: import('@playwright/test').Locator) => demo.getByRole('region', { name: 'Recent actions' })

test('read only: typing changes nothing, and switching it off lets typing in again', async ({ page }) => {
	const { demo, doc } = await open(page)
	await demo.getByRole('switch', { name: 'Read only' }).click()
	await expect(doc).toHaveAttribute('contenteditable', 'false')
	await doc.getByText('Queequeg').click()
	await page.keyboard.type('zzz')
	await expect(doc).not.toContainText('zzz')
	await demo.getByRole('switch', { name: 'Read only' }).click()
	await expect(doc).toHaveAttribute('contenteditable', 'true')
	await doc.getByText('Queequeg').click()
	await page.keyboard.press('End')
	await page.keyboard.type(' Ahoy')
	await expect(doc).toContainText('pipe. Ahoy')
})

test('a section shows only its blocks, and select all plus typing stays inside it', async ({ page }) => {
	const { demo, doc } = await open(page)
	await demo.getByRole('combobox', { name: 'Section' }).click()
	await page.getByRole('option', { name: 'The voyage' }).click()
	await expect(demo.getByTestId('section-title')).toHaveText('The voyage')
	await expect(doc.getByText('Call me Ishmael')).toBeHidden()
	await expect(doc.getByText('Queequeg')).toBeHidden()
	await expect(doc.getByText('grim about the mouth')).toBeVisible()
	await expect(doc.getByText('carpet-bag')).toBeVisible()
	await doc.getByText('grim about the mouth').click()
	await page.keyboard.press('ControlOrMeta+a')
	await page.keyboard.type('Rewritten')
	await expect(doc.getByText('Rewritten')).toBeVisible()
	// Back to the whole page: what was outside is untouched.
	await demo.getByRole('combobox', { name: 'Section' }).click()
	await page.getByRole('option', { name: 'Whole page' }).click()
	await expect(doc.getByText('Call me Ishmael')).toBeVisible()
	await expect(doc).toContainText('The crew')
	await expect(doc).toContainText('Queequeg')
	await expect(doc).not.toContainText('grim about the mouth')
})

test('recent actions is the undo stack: a step goes back to it, and forward again', async ({ page }) => {
	const { demo, doc } = await open(page)
	await doc.getByText('Queequeg').click()
	await page.keyboard.press('End')
	await page.keyboard.type(' One')
	await page.waitForTimeout(700)
	await page.keyboard.press('Enter')
	await page.keyboard.type('Two')
	const list = actions(demo)
	await expect(list.getByRole('button', { name: /Typed/ }).first()).toBeVisible()
	const steps = list.getByRole('button').filter({ hasNotText: 'Undo all' })
	const n = await steps.count()
	expect(n).toBeGreaterThanOrEqual(2)
	await steps.first().click()
	await expect(doc).toContainText('pipe. One')
	await expect(doc).not.toContainText('Two')
	await steps.nth(n - 1).click()
	await expect(doc).toContainText('Two')
	await list.getByRole('button', { name: 'Undo all' }).click()
	await expect(doc).not.toContainText('One')
	// ⌘Z is the same stack: redo by key brings the first step back.
	await doc.getByText('Queequeg').click()
	await page.keyboard.press('ControlOrMeta+Shift+z')
	await expect(doc).toContainText('pipe. One')
})
