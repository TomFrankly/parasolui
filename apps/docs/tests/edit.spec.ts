/**
 * Edit mode on the dev server: Edit opens the page in the editor, Save writes its Markdown back
 * to the file (front matter kept), a pasted picture is saved in docs/images/<page>/ with a path
 * relative to the page, and a change to the file from outside comes into the open editor.
 * Each test puts the page's file back as it was.
 */
import { expect, test, type Page } from '@playwright/test'
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const REPO = resolve(import.meta.dirname, '../../..')
const ID = 'guides/themes'
const FILE = join(REPO, `docs/${ID}.md`)
const IMAGES = join(REPO, `docs/images/${ID}`)
const original = readFileSync(FILE, 'utf8')

test.afterEach(() => {
	writeFileSync(FILE, original)
	rmSync(IMAGES, { recursive: true, force: true })
	// The folders above it too, when the test made them.
	for (let dir = dirname(IMAGES); dir.startsWith(join(REPO, 'docs/images')) && existsSync(dir) && !readdirSync(dir).length; dir = dirname(dir)) rmSync(dir, { recursive: true })
})

async function openEditor(page: Page) {
	await page.goto(`/docs/${ID}/`)
	await page.getByTestId('docs-edit').click()
	const editor = page.locator('.ProseMirror')
	await expect(editor).toBeVisible()
	await expect(page.getByTestId('docs-edit-state')).toContainText('Saved to')
	return editor
}

/** A 1×1 PNG. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

test('Edit, type and Save writes the Markdown back to the file', async ({ page }) => {
	const editor = await openEditor(page)
	await editor.locator('p').first().click()
	await page.keyboard.press('End')
	await page.keyboard.type(' Typed in edit mode.')
	await expect(page.getByTestId('docs-edit-state')).toHaveText('Unsaved changes')
	await page.getByTestId('docs-save').click()
	await expect(page.getByTestId('docs-edit-state')).toContainText('Saved to')
	const saved = readFileSync(FILE, 'utf8')
	expect(saved).toContain(' Typed in edit mode.')
	// Front matter is kept byte for byte, and nothing else changed.
	expect(saved.replace(' Typed in edit mode.', '')).toBe(original)
})

test('A pasted picture is saved in docs/images/<page>/ and kept as a relative path', async ({ page }) => {
	const editor = await openEditor(page)
	await editor.locator('p').first().click()
	await page.keyboard.press('End')
	await page.keyboard.press('Enter')
	await editor.evaluate((el, png) => {
		const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0))
		const data = new DataTransfer()
		data.items.add(new File([bytes], 'dot.png', { type: 'image/png' }))
		el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
	}, PNG)
	await expect(editor.locator('img')).toHaveCount(1)
	await expect.poll(() => (existsSync(IMAGES) ? readdirSync(IMAGES) : [])).toEqual(['dot.png'])
	await expect(editor.locator('img')).toHaveAttribute('src', /\/docs\/images\/guides\/themes\/dot\.png$/)
	await expect(page.getByTestId('docs-save')).toBeEnabled()
	await page.getByTestId('docs-save').click()
	await expect(page.getByTestId('docs-edit-state')).toContainText('Saved to')
	expect(readFileSync(FILE, 'utf8')).toMatch(/!\[[^\]]*\]\(\.\.\/images\/guides\/themes\/dot\.png\)/)
})

test('A change to the file from outside comes into the open editor', async ({ page }) => {
	const editor = await openEditor(page)
	writeFileSync(FILE, original.replace('What this page will cover:', 'What this page will cover, changed on disk:'))
	await expect(editor).toContainText('changed on disk')
	await expect(page.getByTestId('docs-edit-state')).toContainText('Saved to')
})

test('Done closes the editor and shows the saved page', async ({ page }) => {
	const editor = await openEditor(page)
	await editor.locator('p').first().click()
	await page.keyboard.press('End')
	await page.keyboard.type(' Saved by Done.')
	await page.getByTestId('docs-done').click()
	await expect(page.locator('.ProseMirror')).toHaveCount(0)
	await expect(page.locator('article.docs-article')).toContainText('Saved by Done.')
	expect(readFileSync(FILE, 'utf8')).toContain(' Saved by Done.')
})

test('The title, summary and status are typed in place and saved to the front matter', async ({ page }) => {
	await openEditor(page)
	const title = page.getByTestId('docs-edit-title')
	await expect(title).toHaveValue(/\S/)
	await title.fill('Themes, renamed')
	// Enter in the title goes to the summary; Enter there goes into the text.
	await title.press('Enter')
	await expect(page.getByTestId('docs-edit-summary')).toBeFocused()
	await page.getByTestId('docs-edit-summary').fill('A new summary: with a colon.')
	await page.getByTestId('docs-status').click()
	await page.getByTestId('docs-status-draft').click()
	// Picking a status closes the menu (rule 80).
	await expect(page.getByRole('menu')).toHaveCount(0)
	await expect(page.getByTestId('docs-edit-state')).toHaveText('Unsaved changes')
	await page.getByTestId('docs-save').click()
	await expect(page.getByTestId('docs-edit-state')).toContainText('Saved to')
	const head = readFileSync(FILE, 'utf8').split('\n---\n')[0]
	expect(head).toContain('\ntitle: Themes, renamed\n')
	expect(head).toContain("\nsummary: 'A new summary: with a colon.'\n")
	expect(head).toContain('\nstatus: draft')
	// The body is untouched.
	expect(readFileSync(FILE, 'utf8').split('\n---\n').slice(1).join('\n---\n')).toBe(original.split('\n---\n').slice(1).join('\n---\n'))
})

test("A block's grip shows beside it, inside the page's scroll", async ({ page }) => {
	const editor = await openEditor(page)
	const para = editor.locator('p').first()
	const box = (await para.boundingBox())!
	await page.mouse.move(box.x + 20, box.y + 6)
	const grip = page.locator('.pm-grip')
	await expect(grip).toBeVisible()
	const gripBox = (await grip.boundingBox())!
	expect(gripBox.x + gripBox.width).toBeLessThanOrEqual(box.x)
	// Nothing clips it: the point at its middle is the grip.
	const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.pm-grip') !== null, [gripBox.x + gripBox.width / 2, gripBox.y + gripBox.height / 2])
	expect(hit).toBe(true)
})
