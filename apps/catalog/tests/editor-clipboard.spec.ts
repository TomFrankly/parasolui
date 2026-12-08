import { expect, test, type Page } from '@playwright/test'

// The page editor and the real clipboard (rule 81's example alone): Mod+V pastes HTML
// from other apps and Markdown text as blocks; Mod+Shift+V pastes the text as text. Copying list
// rows is editor.spec.ts's; what a copy writes is clipboard/payload.test.ts's.

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

const blocks = (page: Page) => page.locator('.pm-doc > *')
const texts = (page: Page) => blocks(page).evaluateAll((els) => els.map((el) => (el.textContent ?? '').trim()))

async function open(page: Page) {
	await page.goto('/#/solo/rule:81')
	await expect(page.locator('.pm-doc')).toBeVisible()
}

/** Puts the caret at the end of the page's last block, on a new empty line. */
async function newLineAtEnd(page: Page) {
	await blocks(page).last().click()
	await page.keyboard.press('ControlOrMeta+End')
	await page.keyboard.press('Enter')
	// An Enter in a list row makes a row; a second one turns the empty row back into a line.
	if (await blocks(page).last().evaluate((el) => el.matches('[data-flat-list-item]'))) await page.keyboard.press('Enter')
}

/** Writes HTML and text to the system clipboard. */
async function setClipboard(page: Page, html: string, text: string) {
	await page.evaluate(
		async ([h, t]) => navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([h], { type: 'text/html' }), 'text/plain': new Blob([t], { type: 'text/plain' }) })]),
		[html, text],
	)
}

test('Mod+V pastes Google Docs list HTML as rows at their depths', async ({ page }) => {
	await open(page)
	await newLineAtEnd(page)
	const before = (await texts(page)).length
	await setClipboard(page, '<b style="font-weight:normal" id="docs-internal-guid-1"><ul><li aria-level="1"><p role="presentation">Gd one</p></li><li aria-level="2"><p role="presentation">Gd two</p></li></ul></b>', 'Gd one\nGd two')
	await page.keyboard.press('ControlOrMeta+V')
	await expect.poll(() => texts(page)).toContain('Gd two')
	const rows = blocks(page).filter({ hasText: /^Gd (one|two)$/ })
	await expect(rows).toHaveCount(2)
	expect(await rows.evaluateAll((els) => els.map((el) => el.getAttribute('data-depth')))).toEqual(['0', '1'])
	expect((await texts(page)).length).toBe(before + 1)
})

test('Mod+V pastes Markdown text as blocks; Mod+Shift+V pastes it as text', async ({ page }) => {
	await open(page)
	await newLineAtEnd(page)
	await setClipboard(page, '', '- Md row\n- Md row two')
	await page.keyboard.press('ControlOrMeta+V')
	await expect(blocks(page).filter({ hasText: /^Md row two$/ })).toHaveAttribute('data-flat-list-item', /.*/)
	await newLineAtEnd(page)
	await setClipboard(page, '<p><strong>Plain</strong> one</p>', '# Plain one')
	await page.keyboard.press('ControlOrMeta+Shift+V')
	// Headless Chromium has no Paste and Match Style command, so the key only marks the paste; a
	// browser with one pastes right after the key, as this Mod+V does.
	if (!(await texts(page)).includes('# Plain one')) await page.keyboard.press('ControlOrMeta+V')
	const plain = blocks(page).filter({ hasText: '# Plain one' })
	await expect(plain).toHaveCount(1)
	expect(await plain.evaluate((el) => el.tagName)).toBe('P')
	await expect(plain.locator('strong')).toHaveCount(0)
})
