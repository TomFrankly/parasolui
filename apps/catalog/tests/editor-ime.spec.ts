import { devices, expect, test, type Page } from '@playwright/test'

// IME composition and mobile typing in a real Chromium, on rule 81's example. Chromium's own
// composition events come from CDP (`Input.imeSetComposition` while composing, `Input.insertText`
// to commit), the way Japanese, Chinese and accent input reach the page. The Android rows emulate a
// Pixel (its user agent, so ProseMirror takes the Android paths) and change the DOM with no keydown,
// as Gboard does. Safari, iOS and real keyboards can't be driven here; the unit rows are in
// packages/editor/src/behaviour/composition.test.ts.

const blocks = (page: Page) => page.locator('.pm-doc > *')
const block = (page: Page, text: string) => blocks(page).filter({ hasText: text }).first()
/** The block the caret is in. */
const caretBlock = (page: Page) =>
	page.evaluate(() => {
		const node = getSelection()?.anchorNode
		const el = (node instanceof Element ? node : node?.parentElement)?.closest('.pm-doc > *')
		return el ? { tag: el.tagName, text: el.textContent, html: el.innerHTML, empty: el.classList.contains('is-empty') } : null
	})

async function open(page: Page) {
	await page.goto('/#/solo/rule:81')
	await expect(page.locator('.pm-doc')).toBeVisible()
}

/** A new empty paragraph at the end of the page, with the caret in it. */
async function newLine(page: Page) {
	await block(page, 'Hover the edge').click()
	await page.keyboard.press('End')
	await page.keyboard.press('Enter')
}

/**
 * Chromium's IME, through CDP: `update` while composing, `commit` to end with the text, and `key`,
 * a key the IME takes (keyCode 229, `isComposing`): Enter to confirm a pick, or any key on Android,
 * whose keyboard sends 229 for everything. (A plain `keyboard.press` would skip the IME and let the
 * browser act on the key, which a real IME never does.)
 */
async function ime(page: Page) {
	const cdp = await page.context().newCDPSession(page)
	return {
		update: async (...texts: string[]) => {
			for (const text of texts) await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
		},
		commit: (text: string) => cdp.send('Input.insertText', { text }),
		key: async (key = 'Unidentified', commands: string[] = []) => {
			await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229, commands })
			await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 })
		},
	}
}

test.describe('composition', () => {
	test('Japanese: the updates commit as one text, and Enter while composing stays with the IME', async ({ page }) => {
		await open(page)
		await newLine(page)
		const count = await blocks(page).count()
		const { update, commit, key } = await ime(page)
		await update('n', 'に', 'にh', 'にほ', 'にほn', 'にほん')
		await key('Enter')
		await commit('日本')
		await expect(blocks(page)).toHaveCount(count)
		expect((await caretBlock(page))?.text).toBe('日本')
		// After it, Enter is Enter again.
		await page.keyboard.press('Enter')
		await expect(blocks(page)).toHaveCount(count + 1)
	})

	test('the placeholder goes as composing starts, and the text shows once', async ({ page }) => {
		await open(page)
		await newLine(page)
		expect((await caretBlock(page))?.empty).toBe(true)
		const { update, commit } = await ime(page)
		await update('k')
		expect(await caretBlock(page)).toMatchObject({ empty: false, text: 'k' })
		await update('か')
		expect(await caretBlock(page)).toMatchObject({ empty: false, text: 'か' })
		await commit('か')
		expect(await caretBlock(page)).toMatchObject({ empty: false, text: 'か' })
	})

	test('no rule fires mid-composition; a composed `# ` turns the line into a heading once committed', async ({ page }) => {
		await open(page)
		await newLine(page)
		const { update, commit } = await ime(page)
		await update('#', '# ')
		expect(await caretBlock(page)).toMatchObject({ tag: 'P', text: '# ' })
		await commit('# ')
		await expect.poll(async () => (await caretBlock(page))?.tag).toBe('H1')
		expect((await caretBlock(page))?.text).toBe('')
	})

	test('bold whose closing space comes with the composition (Chinese input)', async ({ page }) => {
		await open(page)
		await newLine(page)
		await page.keyboard.type('a **')
		const { update, commit } = await ime(page)
		await update('c', 'cu', '粗体', '粗体** ')
		await commit('粗体** ')
		const line = block(page, '粗体')
		await expect(line.locator('strong')).toHaveText('粗体')
		await expect(line).toHaveText('a 粗体 ')
	})

	test('inline code from a dead-key backtick', async ({ page }) => {
		await open(page)
		await newLine(page)
		await page.keyboard.type('run `ls')
		const { update, commit } = await ime(page)
		await update('`')
		await commit('`')
		await expect(block(page, 'run').locator('code')).toHaveText('ls')
	})

	test('the accent popup: a letter replaced by its accented one', async ({ page }) => {
		await open(page)
		await newLine(page)
		await page.keyboard.type('cafe')
		// macOS marks the letter just typed and composes over it.
		await page.keyboard.press('Shift+ArrowLeft')
		const { update, commit } = await ime(page)
		await update('é')
		await commit('é')
		expect((await caretBlock(page))?.text).toBe('café')
	})

	test('a composition is one undo step, however many updates it had', async ({ page }) => {
		await open(page)
		await newLine(page)
		await page.keyboard.type('ab')
		await page.waitForTimeout(700)
		const { update, commit } = await ime(page)
		const romaji = 'nihongonobunshou'
		await update(...[...romaji].map((_, i) => romaji.slice(0, i + 1)))
		await commit('日本語の文章')
		expect((await caretBlock(page))?.text).toBe('ab日本語の文章')
		await page.keyboard.press('ControlOrMeta+z')
		expect((await caretBlock(page))?.text).toBe('ab')
	})

	test('the / menu: Enter that commits the IME doesn’t pick, the next Enter does', async ({ page }) => {
		await open(page)
		await newLine(page)
		await page.keyboard.type('/')
		const { update, commit, key } = await ime(page)
		await update('h', 'he')
		await expect(page.getByTestId('slash-menu')).toBeVisible()
		await key('Enter')
		await commit('he')
		await expect(page.getByTestId('slash-menu')).toBeVisible()
		expect(await caretBlock(page)).toMatchObject({ tag: 'P', text: '/he' })
		await page.keyboard.press('Enter')
		await expect(page.getByTestId('slash-menu')).toBeHidden()
		await expect.poll(async () => (await caretBlock(page))?.tag).toBe('H1')
	})
})

test.describe('Android keyboard', () => {
	const { defaultBrowserType: _, ...pixel } = devices['Pixel 7']
	test.use(pixel)

	/**
	 * Gboard's Enter and Backspace: a keydown that says only 229, then the edit as a `beforeinput`
	 * (`insertParagraph`, `deleteContentBackward`), which CDP's editing commands give.
	 */
	async function domEdit(page: Page, command: 'insertParagraph' | 'delete') {
		await (await ime(page)).key('Unidentified', [command === 'delete' ? 'deleteBackward' : 'insertNewline'])
	}
	async function gboardText(page: Page, text: string) {
		await (await ime(page)).key()
		await page.keyboard.insertText(text)
	}

	/** A tap on the block holding `text`, then the caret put at its start or end (no Home or End key on a phone). */
	async function tapIn(page: Page, text: string, where: 'start' | 'end' = 'end') {
		await block(page, text).tap()
		await block(page, text).evaluate((el, where) => {
			const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
			let node = walker.nextNode() as Text
			if (where === 'end') for (let next = walker.nextNode(); next; next = walker.nextNode()) node = next as Text
			getSelection()?.collapse(node, where === 'end' ? node.length : 0)
		}, where)
		await page.waitForTimeout(50)
	}

	test('Enter with no key splits a list row, and on an empty row leaves the list', async ({ page }) => {
		await open(page)
		await tapIn(page, 'Stove')
		const count = await blocks(page).count()
		await domEdit(page, 'insertParagraph')
		await expect(blocks(page)).toHaveCount(count + 1)
		await expect.poll(async () => (await caretBlock(page))?.tag).toBe('DIV')
		expect((await caretBlock(page))?.text).toBe('')
		await domEdit(page, 'insertParagraph')
		await expect(blocks(page)).toHaveCount(count + 1)
		await expect.poll(async () => (await caretBlock(page))?.tag).toBe('P')
	})

	test('Backspace with no key at the start of a row turns it to text, as the key does', async ({ page }) => {
		await open(page)
		await tapIn(page, 'Stove', 'start')
		await domEdit(page, 'delete')
		await expect.poll(async () => (await caretBlock(page))?.tag).toBe('P')
		expect((await caretBlock(page))?.text).toBe('Stove')
	})

	test('Backspace with no key right after a Markdown shortcut takes it back', async ({ page }) => {
		await open(page)
		await tapIn(page, 'Hover the edge')
		await domEdit(page, 'insertParagraph')
		await gboardText(page, '#')
		await gboardText(page, ' ')
		await expect.poll(async () => (await caretBlock(page))?.tag).toBe('H1')
		await domEdit(page, 'delete')
		await expect.poll(async () => (await caretBlock(page))?.tag).toBe('P')
		expect((await caretBlock(page))?.text).toBe('# ')
	})

	test('a word Gboard composes, then its space, makes bold', async ({ page }) => {
		await open(page)
		await tapIn(page, 'Hover the edge')
		await domEdit(page, 'insertParagraph')
		await gboardText(page, '**')
		const { update, commit } = await ime(page)
		await update('b', 'bo', 'bol', 'bold', 'bold**')
		await commit('bold**')
		await gboardText(page, ' ')
		await expect(page.locator('.pm-doc strong', { hasText: 'bold' })).toHaveCount(1)
	})
})

test.describe('touch screen', () => {
	const { defaultBrowserType: _, ...pixel } = devices['Pixel 7']
	test.use(pixel)

	test('a selection keeps its tools in the keyboard toolbar, at the bottom of the visible area', async ({ page }) => {
		await open(page)
		const line = block(page, 'A row takes')
		await line.tap()
		await line.evaluate((el) => {
			const text = el.firstChild as Text
			getSelection()?.setBaseAndExtent(text, 2, text, 5)
		})
		const bar = page.getByTestId('keyboard-toolbar')
		await expect(bar).toBeVisible()
		await expect(page.getByTestId('format-bar')).toHaveCount(0)
		const box = (await bar.boundingBox())!
		const vv = await page.evaluate(() => ({ top: visualViewport!.offsetTop, height: visualViewport!.height, width: visualViewport!.width }))
		expect(box.y + box.height).toBeGreaterThan(vv.top + vv.height - 20)
		expect(box.y + box.height).toBeLessThanOrEqual(vv.top + vv.height)
		expect(Math.abs(box.x + box.width / 2 - vv.width / 2)).toBeLessThan(2)
	})

	test('no block grip shows, and a tap beside the block opens nothing', async ({ page }) => {
		await open(page)
		const line = block(page, 'A row takes')
		await line.tap()
		await expect(page.getByTestId('keyboard-toolbar')).toBeVisible()
		const box = (await line.boundingBox())!
		const x = Math.max(2, box.x - 12), y = box.y + box.height / 2
		expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-testid="block-grip"]'), [x, y])).toBe(false)
		await expect(page.locator('.pm-grip').first()).toHaveCSS('opacity', '0')
		await page.touchscreen.tap(x, y)
		await expect(page.getByTestId('block-menu')).toHaveCount(0)
	})
})
