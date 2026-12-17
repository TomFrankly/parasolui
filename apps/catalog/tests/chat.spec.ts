import { expect, test, type Page } from '@playwright/test'

// The chat parts (@parasolui/ui/chat), through their catalog examples.

async function solo(page: Page, slug: string) {
	await page.goto(`/#/solo/part:${slug}`)
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', `part:${slug}`)
}

test('ChatComposer: Shift+Enter breaks the line, Enter sends and clears, Send turns into Stop', async ({ page }) => {
	await solo(page, 'chatcomposer')
	const input = page.locator('[data-chat-input]')
	const send = page.locator('[data-chat-send]')
	await expect(send).toBeDisabled()
	await input.click()
	await page.keyboard.type('First line')
	await page.keyboard.press('Shift+Enter')
	await page.keyboard.type('second')
	await expect(input).toHaveValue('First line\nsecond')
	const oneLine = (await input.boundingBox())!.height
	await page.keyboard.press('Shift+Enter')
	await page.keyboard.type('third')
	expect((await input.boundingBox())!.height).toBeGreaterThan(oneLine)

	await page.keyboard.press('Enter')
	await expect(input).toHaveValue('')
	await expect(page.getByText('Sent: First line')).toBeVisible()
	await expect(page.locator('[data-chat-stop]')).toBeVisible()
	await expect(send).toHaveCount(0)
	await page.locator('[data-chat-stop]').click()
	await expect(page.locator('[data-chat-send]')).toBeVisible()
})

test('ChatComposer: the tools line never wraps, even narrow', async ({ page }) => {
	await page.setViewportSize({ width: 380, height: 700 })
	await solo(page, 'chatcomposer')
	const tools = page.locator('[data-chat-tools]')
	// Every visible item sits on one line: their middles agree.
	const middles = await tools.locator(':scope > *').evaluateAll((els) =>
		els.map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => r.top + r.height / 2),
	)
	expect(Math.max(...middles) - Math.min(...middles)).toBeLessThan(4)
})

test('ChatToolCall: a call with details opens and closes', async ({ page }) => {
	await solo(page, 'chattoolcall')
	const call = page.getByRole('button', { name: /Web search/ })
	await expect(call).toHaveAttribute('aria-expanded', 'false')
	await call.click()
	await expect(call).toHaveAttribute('aria-expanded', 'true')
	await expect(page.getByRole('link', { name: /Snippets/ })).toBeVisible()
	await call.press('Enter')
	await expect(call).toHaveAttribute('aria-expanded', 'false')
})

test('ChatPane: a starter asks, the answer streams under it, Stop and Ask again work', async ({ page }) => {
	await solo(page, 'chatpane')
	await page.locator('[data-chat-starter]', { hasText: 'What are runes?' }).click()
	const turn = page.locator('[data-chat-turn]').last()
	await expect(turn.locator('[data-chat-bubble]')).toHaveText('What are runes?')
	await expect(turn.getByRole('status')).toContainText('Thinking')
	await expect(turn.locator('[data-chat-answer="writing"]')).toBeVisible()

	// The question eases to the top of the log.
	const log = page.locator('[data-chat-log]')
	await expect
		.poll(async () => (await turn.boundingBox())!.y - (await log.boundingBox())!.y)
		.toBeLessThan(24)

	await page.locator('[data-chat-stop]').click()
	await expect(turn.getByText('Stopped')).toBeVisible()
	await expect(turn.locator('[data-chat-answer="done"]')).toBeVisible()
	await turn.locator('[data-chat-again]').click()
	await expect(turn.getByText('Stopped')).toHaveCount(0)
	await expect(turn.locator('[data-chat-answer="done"]')).toBeVisible({ timeout: 15_000 })
	await expect(turn.locator('[data-chat-copy]')).toBeVisible()
})

test('ChatPane: the jump button shows while the answer runs below the log, and takes you there', async ({ page }) => {
	await solo(page, 'chatpane')
	await page.locator('[data-chat-starter]', { hasText: 'What are runes?' }).click()
	const jump = page.locator('[data-chat-jump]')
	await expect(jump).toBeVisible({ timeout: 15_000 })
	await expect(page.locator('[data-chat-answer="done"]')).toBeVisible({ timeout: 15_000 })
	await jump.click()
	await expect(jump).toHaveCount(0)
	await expect(page.locator('[data-chat-copy]').last()).toBeInViewport()
})

test('ChatPane: a failed answer shows Retry, and Retry answers', async ({ page }) => {
	await solo(page, 'chatpane')
	const input = page.locator('[data-chat-input]')
	await page.locator('[data-chat-starter]', { hasText: 'What are runes?' }).click()
	await expect(page.locator('[data-chat-answer="done"]')).toBeVisible({ timeout: 15_000 })
	await input.fill('And $props?')
	await input.press('Enter')
	const turn = page.locator('[data-chat-turn]').last()
	await expect(turn.getByRole('alert')).toContainText('connection dropped')
	await turn.locator('[data-chat-retry]').click()
	await expect(turn.getByRole('alert')).toHaveCount(0)
	await expect(turn.locator('[data-chat-answer="done"]')).toBeVisible({ timeout: 15_000 })
})

test('ChatMarkdown: HTML in the text is shown, never run', async ({ page }) => {
	await solo(page, 'chatmarkdown')
	const field = page.getByRole('textbox').first()
	await field.fill('Hi <img src=x onerror="window.__pwned=1"> **bold** [link](javascript:alert(1))')
	const out = page.locator('[data-selectable]').last()
	await expect(out.locator('strong')).toHaveText('bold')
	await expect(out.locator('img')).toHaveCount(0)
	await expect(out).toContainText('<img src=x')
	expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined()
	await expect(out.locator('a[href^="javascript"]')).toHaveCount(0)
})

test('ChatComposer: no scrollbar while it grows (rule 108); a paste loses its trailing newline', async ({ page }) => {
	await solo(page, 'chatcomposer')
	const input = page.locator('[data-chat-input]')
	await input.click()
	await page.keyboard.type('One')
	await page.keyboard.press('Shift+Enter')
	await page.keyboard.type('Two')
	await expect(input).toHaveCSS('overflow-y', 'hidden')
	await input.fill(Array.from({ length: 12 }, (_, i) => `Line ${i + 1}`).join('\n'))
	await expect(input).toHaveAttribute('data-full')
	await expect(input).toHaveCSS('overflow-y', 'auto')

	await input.fill('')
	await input.evaluate((el) => {
		const data = new DataTransfer()
		data.setData('text/plain', 'Copied bubble\n\n')
		el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
	})
	await expect(input).toHaveValue('Copied bubble')
})

test('CodeBlock: the hover bar wraps, collapses and expands (rule 109)', async ({ page }) => {
	await solo(page, 'codeblock')
	const [short, long] = [page.locator('[data-code-block][data-language="bash"]'), page.locator('[data-code-block]').last()]
	await expect(short).toHaveAttribute('data-wrap', 'true')
	await short.hover()
	await short.getByTestId('code-block-actions-wrap').click()
	await expect(short).not.toHaveAttribute('data-wrap', 'true')
	await expect(short.locator('pre')).toHaveCSS('white-space', 'pre')
	await expect(short.getByTestId('code-block-actions-collapse')).toHaveCount(0)

	const showAll = long.locator('[data-code-show-all]')
	await expect(showAll).toHaveText('Show all 80 lines')
	const folded = (await long.boundingBox())!.height
	await showAll.click()
	await expect(showAll).toHaveCount(0)
	expect((await long.boundingBox())!.height).toBeGreaterThan(folded + 100)
	await long.hover()
	await long.getByTestId('code-block-actions-collapse').click()
	await expect(long.locator('[data-code-show-all]')).toBeVisible()
	// Collapsed, the code is clipped at its content edge, so no next line peeks past the fade.
	const clip = await long.locator('pre').evaluate((el) => getComputedStyle(el).clipPath)
	expect(clip).toContain('inset')
	await expect(long.locator('.parasol-code-block-fade')).toHaveCSS('bottom', '0px')
})

test('CodeBlock: highlights by language in the theme\'s syntax colors, Svelte included', async ({ page }) => {
	await solo(page, 'codeblock')
	const ts = page.locator('[data-code-block][data-language="ts"]').first()
	await expect(ts).toHaveAttribute('data-highlighted', '')
	const keyword = ts.locator('.hljs-keyword').first()
	await expect(keyword).toHaveText('type')
	const syntax = await page.evaluate(() => {
		const probe = document.createElement('span')
		probe.style.color = 'var(--parasol-code-syntax-keyword)'
		document.body.append(probe)
		const c = getComputedStyle(probe).color
		probe.remove()
		return c
	})
	await expect(keyword).toHaveCSS('color', syntax)
	// The text is the code exactly, so selecting and copying it is unchanged.
	expect(await ts.locator('pre').innerText()).toContain("type Rune = '$state' | '$derived' | '$effect'")
	const svelte = page.locator('[data-code-block][data-language="svelte"]')
	await expect(svelte.locator('.hljs-tag').first()).toBeVisible()
	await expect(svelte.locator('.hljs-keyword', { hasText: 'let' })).toHaveCount(1)
})

test('CodeBlock: numbers its lines without copying them, and tints the line under the pointer', async ({ page }) => {
	await solo(page, 'codeblock')
	const ts = page.locator('[data-code-block][data-language="ts"]').first()
	await expect(ts).toHaveAttribute('data-numbered', '')
	const lines = ts.locator('.parasol-code-line')
	await expect(lines).toHaveCount(11)
	const number = await lines.nth(2).evaluate((el) => getComputedStyle(el, '::before').content)
	expect(number).toBe('"3"')
	// Numbers are CSS, so the code's text (what a selection copies) has none.
	const text = await ts.locator('pre').innerText()
	expect(text.split('\n')[0]).toBe("type Rune = '$state' | '$derived' | '$effect'")
	expect(text).not.toMatch(/^\d/m)
	// The pointer's line tints; its neighbour doesn't.
	const clear = await lines.nth(4).evaluate((el) => getComputedStyle(el).backgroundColor)
	await lines.nth(3).hover()
	const tint = await lines.nth(3).evaluate((el) => getComputedStyle(el).backgroundColor)
	expect(tint).not.toBe(clear)
	expect(await lines.nth(4).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(clear)
	// The tint reaches across the block's width.
	const [line, block] = [(await lines.nth(3).boundingBox())!, (await ts.boundingBox())!]
	expect(line.width).toBeGreaterThan(block.width - 4)
	// A one-line block shows no number.
	await expect(page.locator('[data-code-block][data-language="bash"]')).not.toHaveAttribute('data-numbered', '')
})

test('ContentTable: striped rows, and Copy as Markdown copies the table with its alignment', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write'])
	await solo(page, 'contenttable')
	const table = page.locator('[data-content-table]').nth(1)
	const copy = table.getByRole('button', { name: 'Copy table as Markdown' })
	await expect(copy).toHaveAttribute('data-label', 'Copy as Markdown')
	await copy.click()
	await expect(copy).toHaveAttribute('data-label', 'Copied')
	const md = await page.evaluate(() => navigator.clipboard.readText())
	expect(md.split('\n').slice(0, 3)).toEqual([
		'| Aspect | CSS Grid | Flexbox | Since |',
		'| --- | --- | --- | ---: |',
		'| Dimensions | Two-dimensional (rows and columns) | One-dimensional (a single row or column) | 2017 |',
	])
	// The tab's label is CSS, so selecting the table never picks it up.
	expect(await table.evaluate((el) => (el as HTMLElement).innerText)).not.toContain('Copy as Markdown')
	const [odd, even] = [table.locator('tbody tr').nth(0).locator('td').first(), table.locator('tbody tr').nth(1).locator('td').first()]
	expect(await odd.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(await even.evaluate((el) => getComputedStyle(el).backgroundColor))
})

test('ChatContextMeter: green when there is room, red when nearly full', async ({ page }) => {
	await solo(page, 'chatcontextmeter')
	const meter = page.locator('[data-chat-context-meter]').first()
	await expect(meter).toHaveAttribute('data-chat-context-meter', 'green')
	await expect(meter).toHaveAccessibleName('Context: 12% used')
	await page.getByRole('slider', { name: 'Tokens used' }).focus()
	await page.keyboard.press('End')
	await expect(meter).toHaveAttribute('data-chat-context-meter', 'red')
	await meter.click()
	await expect(page.locator('[data-chat-context-card]')).toContainText('200k / 200k · 100%')
})

test('ChatBubble: Copy and Rewind show under a question on hover', async ({ page }) => {
	await solo(page, 'chatbubble')
	const ask = page.locator('[data-chat-ask-actions]')
	await expect(ask).toHaveCSS('opacity', '0')
	await page.locator('[data-chat-bubble]').last().hover()
	await expect(ask).toHaveCSS('opacity', '1')
	await ask.locator('[data-chat-rewind]').click()
	await expect(page.getByText('Rewound: the question is back')).toBeVisible()
})

test('Sidebar: the edge resizes it, keys nudge it, a double-click resets (rule 110)', async ({ page }) => {
	await solo(page, 'sidebar')
	const nav = page.getByRole('navigation', { name: 'Example sidebar' })
	const grip = nav.locator('.parasol-sidebar-grip')
	const start = (await nav.boundingBox())!.width
	const box = (await grip.boundingBox())!
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	await page.mouse.down()
	await page.mouse.move(box.x + 80, box.y + box.height / 2, { steps: 4 })
	await page.mouse.up()
	expect((await nav.boundingBox())!.width).toBeGreaterThan(start + 60)
	await grip.dblclick()
	await expect.poll(async () => (await nav.boundingBox())!.width).toBe(start)
	await grip.focus()
	await page.keyboard.press('ArrowRight')
	expect((await nav.boundingBox())!.width).toBeGreaterThan(start)
	await grip.dblclick()
})

test('SidebarItem: a row menu shows its ⋯ on hover and opens on right-click', async ({ page }) => {
	await solo(page, 'sidebaritem')
	const row = page.getByRole('button', { name: 'A row menu' })
	const grip = page.getByRole('button', { name: 'Row menu', exact: true })
	const face = page.locator('.parasol-sidebar-li', { has: row }).last().locator('> .parasol-sidebar-menu')
	await expect(face).toHaveCSS('opacity', '0')
	await row.hover()
	await expect(face).toHaveCSS('opacity', '1')
	// No box of its own round the ⋯ (the row's fill shows through), and the label ends before it.
	await expect(face).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
	const text = (await row.locator('.parasol-sidebar-text').boundingBox())!
	expect(text.x + text.width).toBeLessThanOrEqual((await grip.boundingBox())!.x)
	await row.click({ button: 'right' })
	await expect(page.getByRole('menuitem', { name: 'Rename' })).toBeVisible()
	await page.keyboard.press('Escape')
	await grip.click()
	await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeVisible()
})
