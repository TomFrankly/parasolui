// Sub-page blocks in the Pages section: a page's children are page blocks in its text, drawn
// live from the tree. `/page` makes and opens a page inside; a rename in the sidebar shows on the
// block at once; deleting a block trashes its page and undo brings it back. Needs the museum data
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

const block = (page: Page, id: string) => page.getByTestId('page-editor').locator(`.pm-page[data-page="${id}"]`)

test('a page’s children are page blocks; a click opens one', async ({ page }) => {
	await open(page, 'wiki')
	await expect(block(page, 'author-giorgio-vasari')).toContainText('Giorgio Vasari')
	await expect(block(page, 'block-sampler')).toContainText('Block sampler')
	// An author lists their books as page blocks, each with its cover.
	await block(page, 'author-giorgio-vasari').click()
	await expect(page).toHaveURL(/#\/pages\/author-giorgio-vasari$/)
	await expect(block(page, 'book-25326').locator('img')).toBeVisible()
	await expect(page.getByTestId('page-editor').locator('.pm-page')).toHaveCount(5)
})

test('/page makes a page inside and opens it; its block is there on the way back', async ({ page }) => {
	await open(page, 'coming-soon')
	const editor = page.getByTestId('page-editor').locator('.ProseMirror')
	await editor.locator('> *').last().click()
	await page.keyboard.press('End')
	await page.keyboard.press('Enter')
	await page.keyboard.type('/page')
	await page.keyboard.press('Enter')
	await expect(page).not.toHaveURL(/coming-soon$/)
	const made = decodeURIComponent(page.url().split('/pages/')[1])
	await page.getByTestId('page-title').fill('Pichu notes')
	await page.getByRole('navigation', { name: 'Breadcrumbs' }).getByRole('button', { name: 'Coming soon' }).click()
	await expect(page).toHaveURL(/coming-soon$/)
	await expect(block(page, made)).toContainText('Pichu notes')
	// The sidebar has it inside Coming soon.
	await expect(page.locator(`[data-page-row="${made}"]`)).toBeVisible()
})

test('a rename in the sidebar shows on the block at once', async ({ page }) => {
	await open(page, 'wiki')
	await page.locator('[data-page-row="block-sampler"]').click({ button: 'right' })
	await page.getByTestId('page-menu-rename').click()
	const field = page.getByTestId('page-rename').locator('input').or(page.getByTestId('page-rename')).first()
	await field.fill('Sampler of blocks')
	await field.press('Enter')
	await expect(block(page, 'block-sampler')).toContainText('Sampler of blocks')
})

test('deleting a block trashes its page; undo brings it back', async ({ page }) => {
	await open(page, 'wiki')
	const target = block(page, 'coming-soon')
	await expect(target).toBeVisible()
	// Select the block with the arrow keys (a click would open it): it's just above Getting started.
	await page.getByTestId('page-editor').getByRole('heading', { name: 'Getting started' }).click()
	await page.keyboard.press('Home')
	await page.keyboard.press('ArrowUp')
	await expect(target).toHaveClass(/ProseMirror-selectednode/)
	await page.keyboard.press('Backspace')
	await expect(target).toHaveCount(0)
	await expect(page.locator('[data-page-row="coming-soon"]')).toHaveCount(0)
	await page.keyboard.press('ControlOrMeta+z')
	await expect(block(page, 'coming-soon')).toBeVisible()
	await expect(page.locator('[data-page-row="coming-soon"]')).toBeVisible()
})
