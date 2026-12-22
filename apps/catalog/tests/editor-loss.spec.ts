// Words a person could lose with real keys, a real mouse, the real clipboard and a real input
// method: what jsdom can't show. The same actions in every combination are in
// packages/editor/src/behaviour/loss-*.test.ts.
import { expect, test, type Page } from '@playwright/test'
import type { EditorView } from 'prosemirror-view'
import { callout, everyBlock, p } from './every-block'

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

type Json = (typeof everyBlock)[number]
type Api = { view: EditorView; reloadDoc: (view: EditorView, doc: unknown) => boolean; errors: string[]; start: string }
const toggle = (title: string, ...content: Json[]) => ({ type: 'toggle', content: [{ type: 'toggle_summary', content: [{ type: 'text', text: title }] }, ...content] }) as Json
const quote = (...content: Json[]) => ({ type: 'blockquote', content }) as Json

/** The bench page with these blocks in it, its toggles closed, as the first undo step's start. */
async function open(page: Page, blocks: Json[]) {
	await page.addInitScript(() => performance.setResourceTimingBufferSize(100000))
	await page.goto('/#/editor-bench?blocks=10')
	await expect(page.getByTestId('editor-bench')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 })
	await page.evaluate(async (blocks) => {
		const find = (s: string) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(s))!
		const { editorIn } = await import(/* @vite-ignore */ find('/editor/src/ui/editor-registry.ts'))
		const { reloadDoc } = await import(/* @vite-ignore */ find('/editor/src/core/reload.ts'))
		const view: EditorView = editorIn(document)
		const errors: string[] = []
		window.addEventListener('error', (e) => errors.push(e.message))
		reloadDoc(view, view.state.schema.nodeFromJSON({ type: 'doc', content: blocks }))
		;(window as unknown as { __loss: unknown }).__loss = { view, reloadDoc, errors, start: view.state.doc.textBetween(0, view.state.doc.content.size, '|') }
	}, blocks)
}
const text = (page: Page) =>
	page.evaluate(() => {
		const { view } = (window as unknown as { __loss: Api }).__loss
		return view.state.doc.textBetween(0, view.state.doc.content.size, '|')
	})
const errors = (page: Page) => page.evaluate(() => (window as unknown as { __loss: Api }).__loss.errors)
/** A real click in a line, then the caret to its end. */
async function caretIn(page: Page, line: string, key: 'Home' | 'End' = 'End') {
	await page.locator('.pm-doc').getByText(line, { exact: true }).first().click()
	await page.keyboard.press(key === 'End' ? 'ControlOrMeta+ArrowRight' : 'ControlOrMeta+ArrowLeft')
}

const pairs: [string, Json[]][] = [
	['a quote into a toggle', [p('zero'), quote(p('alpha')), toggle('beta', p('gamma')), p('last')]],
	['a callout into a toggle', [p('zero'), callout(p('alpha')), toggle('beta', p('gamma')), p('last')]],
	['a callout into a quote', [p('zero'), callout(p('alpha')), quote(p('beta')), p('last')]],
]
for (const [name, blocks] of pairs)
	for (const key of ['Backspace', 'x', 'Enter', 'paste'])
		test(`${key} over a selection from ${name} takes out what was selected and nothing else`, async ({ page }) => {
			await open(page, blocks)
			await page.evaluate(() => navigator.clipboard.writeText('pasted'))
			await caretIn(page, 'alpha')
			await page.keyboard.press('ArrowLeft')
			await page.keyboard.press('ArrowLeft')
			for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowRight')
			const picked = await page.evaluate(() => getSelection()!.toString().replace(/\s/g, ''))
			expect(picked).toBe('habe')
			await page.keyboard.press(key === 'paste' ? 'ControlOrMeta+v' : key)
			await page.waitForTimeout(100)
			const now = await text(page)
			expect.soft(await errors(page)).toEqual([])
			for (const kept of ['zero', 'alp', 'ta', 'last']) expect.soft(now).toContain(kept)
			expect.soft(now).not.toContain('alpha')
			if (key === 'x') expect(now).toContain('alpx')
			if (key === 'paste') expect(now).toContain('alppasted')
			// What the page shows is what is saved.
			const shown = await page.evaluate(() => (window as unknown as { __loss: Api }).__loss.view.dom.innerText.replace(/\s/g, ''))
			expect(shown).toContain(now.split('|').filter(Boolean)[0])
		})

test('Shift+Right from a closed toggle’s title, then Backspace, keeps what the toggle hides', async ({ page }) => {
	await open(page, [toggle('Title', p('hidden one'), p('hidden two')), p('next')])
	await expect(page.locator('.pm-doc').getByText('hidden one')).toBeHidden()
	await caretIn(page, 'Title')
	await page.keyboard.press('Shift+ArrowRight')
	await page.keyboard.press('Backspace')
	expect(await text(page)).toContain('hidden one')
})

test('a drag over the text from a closed toggle’s title into the next line, typed over, keeps what the toggle hides', async ({ page }) => {
	await open(page, [toggle('Title', p('hidden one'), p('hidden two')), p('next line')])
	const from = (await page.locator('.pm-doc').getByText('Title', { exact: true }).first().boundingBox())!
	const to = (await page.locator('.pm-doc').getByText('next line').boundingBox())!
	await page.mouse.move(from.x + 14, from.y + from.height / 2)
	await page.mouse.down()
	await page.mouse.move(to.x + 14, to.y + to.height / 2, { steps: 8 })
	await page.mouse.up()
	await page.keyboard.type('x')
	expect(await text(page)).toContain('hidden one')
})

test('the whole page cut and pasted back is the same page', async ({ page }) => {
	await open(page, everyBlock)
	const doc = () => page.evaluate(() => JSON.stringify((window as unknown as { __loss: Api }).__loss.view.state.doc.toJSON(), (k, v) => (k === 'id' ? undefined : v)))
	const before = await doc()
	await page.locator('.pm-doc p').first().click()
	for (let i = 0; i < 3; i++) await page.keyboard.press('ControlOrMeta+a')
	await page.keyboard.press('ControlOrMeta+x')
	expect((await text(page)).replace(/\|/g, '')).toBe('')
	await page.keyboard.press('ControlOrMeta+v')
	await expect.poll(async () => (await doc()) === before).toBe(true)
	await page.keyboard.press('ControlOrMeta+z')
	await page.keyboard.press('ControlOrMeta+z')
	expect(await doc()).toBe(before)
})

// A block gets its id with the first change to it, so a page never opened before (imported, or
// made by an app) has none while the first word is composed.
for (const ids of [true, false])
	test.describe(`an input method, in a block ${ids ? 'with an id' : 'that has no id yet'}`, () => {
		async function composing(page: Page) {
			const line = (t: string): Json => ({ ...p(t), attrs: ids ? { id: `id-${t}` } : {} })
			await open(page, [line('One'), line('Two')])
			await caretIn(page, 'One')
			const cdp = await page.context().newCDPSession(page)
			for (const t of ['に', 'にほ', 'にほん']) await cdp.send('Input.imeSetComposition', { text: t, selectionStart: t.length, selectionEnd: t.length })
			return cdp
		}
		test('commits the word composed', async ({ page }) => {
			const cdp = await composing(page)
			await cdp.send('Input.insertText', { text: '日本' })
			expect(await text(page)).toBe('One日本|Two')
		})
		test('keeps the word being composed when the page is saved meanwhile', async ({ page }) => {
			const cdp = await composing(page)
			// The save runs 400 ms after a change.
			await page.waitForTimeout(700)
			await cdp.send('Input.insertText', { text: '日本' })
			expect(await text(page)).toBe('One日本|Two')
		})
		test('keeps the word being composed when another line changes from outside', async ({ page }) => {
			const cdp = await composing(page)
			await page.evaluate(() => {
				const { view, reloadDoc } = (window as unknown as { __loss: Api }).__loss
				const json = view.state.doc.toJSON()
				json.content[1].content = [{ type: 'text', text: 'Two there' }]
				reloadDoc(view, view.state.schema.nodeFromJSON(json))
			})
			await cdp.send('Input.insertText', { text: '日本' })
			expect(await text(page)).toBe('One日本|Two there')
		})
	})

test('a closed toggle dragged by its grip takes what it hides along, and undo puts it back', async ({ page }) => {
	await open(page, [toggle('Title', p('hidden one')), p('middle'), p('last')])
	const before = await text(page)
	const from = (await page.locator('.pm-doc').getByText('Title', { exact: true }).first().boundingBox())!
	await page.mouse.move(from.x + 8, from.y + from.height / 2)
	const grip = (await page.getByTestId('block-grip').boundingBox())!
	const to = (await page.locator('.pm-doc').getByText('last', { exact: true }).boundingBox())!
	await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
	await page.mouse.down()
	await page.mouse.move(grip.x + grip.width / 2, grip.y + 30, { steps: 3 })
	await page.mouse.move(grip.x + grip.width / 2, to.y + to.height * 0.9, { steps: 8 })
	await page.mouse.up()
	await expect.poll(() => text(page)).toMatch(/last\|+Title\|hidden one/)
	await page.keyboard.press('ControlOrMeta+z')
	expect(await text(page)).toBe(before)
})
