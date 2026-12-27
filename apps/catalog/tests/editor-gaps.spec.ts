// The gaps around a widget between two blocks, measured in a real browser (jsdom lays nothing
// out; packages/editor/src/core/gaps.test.ts checks the classes): the gap cursor between two page
// blocks, the "nothing here" line of an empty section, an upload's placeholder. Each widget is the
// element before the next block, so that block takes the plain gap, and the widget takes the gap
// the block before it gives.
import { expect, test, type Page } from '@playwright/test'

async function open(page: Page) {
	await page.addInitScript(() => performance.setResourceTimingBufferSize(100000))
	await page.goto('/#/editor-bench?blocks=10')
	await expect(page.getByTestId('editor-bench')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 })
	// The editor and the section module, as the page loaded them.
	await page.evaluate(async () => {
		const find = (s: string) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(s))!
		const { editorIn } = await import(/* @vite-ignore */ find('/editor/src/ui/editor-registry.ts'))
		const section = await import(/* @vite-ignore */ find('/extensions/section/section.ts'))
		;(window as unknown as { __gaps: unknown }).__gaps = { view: editorIn(document), section }
	})
}

type Box = { top: number; bottom: number; mt: number }

/** Loads blocks (`p:text`, `h2:text`, `row:text`, `page:title`) and returns nothing; then `boxes` measures the page's elements. */
const load = (page: Page, blocks: string[]) =>
	page.evaluate((blocks) => {
		const { view } = (window as unknown as { __gaps: { view: import('prosemirror-view').EditorView } }).__gaps
		const s = view.state.schema
		const nodes = blocks.map((b, i) => {
			const [kind, text] = b.split(':')
			if (kind === 'page') return s.nodes.page.createAndFill({ id: `g${i}`, title: text })!
			if (kind === 'row') return s.nodes.flat_list_item.create({ kind: 'bullet' }, s.text(text))
			if (kind === 'p') return s.nodes.paragraph.create(null, s.text(text))
			return s.nodes.heading.create({ level: Number(kind.slice(1)) }, s.text(text))
		})
		view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, nodes))
	}, blocks)

const boxes = (page: Page) =>
	page.evaluate(() => {
		const { view } = (window as unknown as { __gaps: { view: import('prosemirror-view').EditorView } }).__gaps
		const top = view.dom.getBoundingClientRect().top
		return [...view.dom.children].map((el) => {
			const r = el.getBoundingClientRect()
			return { el: el.className.split(' ')[0] || el.tagName, top: r.top - top, bottom: r.bottom - top, mt: parseFloat(getComputedStyle(el).marginTop) }
		})
	})

test('the gap cursor between two page blocks: the second drops to the plain gap, the line just above it', async ({ page }) => {
	await open(page)
	await load(page, ['p:Above', 'page:First', 'page:Second', 'p:Below'])
	await page.locator('.pm-doc > p').first().click()
	await page.keyboard.press('End')
	await page.keyboard.press('ArrowDown')
	const [, first, second] = await boxes(page)
	expect(second.top - first.bottom, 'two page blocks sit close').toBe(4)
	await page.keyboard.press('ArrowRight')
	await expect(page.locator('.ProseMirror-gapcursor')).toHaveCount(1)
	const shown = await boxes(page)
	const cursor = shown.find((b) => b.el === 'ProseMirror-gapcursor')! as Box
	const [s1, s2] = shown.filter((b) => b.el === 'pm-page')
	expect(s2.top - s1.bottom, 'the plain gap while the cursor shows').toBe(10)
	expect(cursor.top, 'the cursor sits at the second block’s top').toBe(s2.top)
	expect(await page.locator('.ProseMirror-gapcursor').evaluate((el) => getComputedStyle(el, '::after').top), 'its line 2px above').toBe('-2px')
})

test('an empty section’s line after its hidden heading has the gap under a heading', async ({ page }) => {
	await open(page)
	await load(page, ['h1:Top', 'p:Intro', 'h3:Empty', 'h3:Next', 'p:Text'])
	await page.evaluate(() => {
		const g = (window as unknown as { __gaps: { view: unknown; section: { showSection: (v: unknown, p: unknown) => boolean } } }).__gaps
		g.section.showSection(g.view, [{ level: 1, text: 'Top' }, { level: 3, text: 'Empty' }])
	})
	await expect(page.locator('.pm-section-empty')).toHaveCount(1)
	expect(await page.locator('.pm-section-empty').evaluate((el) => getComputedStyle(el).marginTop)).toBe('10px')
})

test('an upload’s placeholder takes the gap the block before gives, and the block after it the plain gap', async ({ page }) => {
	await open(page)
	await load(page, ['row:One', 'row:Two', 'h2:Heading', 'p:Paragraph'])
	await page.evaluate(() => {
		const { view } = (window as unknown as { __gaps: { view: import('prosemirror-view').EditorView } }).__gaps
		const uploads = view.state.plugins.find((p) => (p as unknown as { key: string }).key.startsWith('editor-uploads'))!
		const d = view.state.doc
		const afterRow = d.child(0).nodeSize
		const afterHeading = afterRow + d.child(1).nodeSize + d.child(2).nodeSize
		view.dispatch(view.state.tr.setMeta(uploads, { add: { pos: afterRow, id: 'u1', label: 'a.png' } }))
		view.dispatch(view.state.tr.setMeta(uploads, { add: { pos: afterHeading, id: 'u2', label: 'b.png' } }))
	})
	await expect(page.locator('.ref-uploading')).toHaveCount(2)
	const all = await boxes(page)
	expect(all.map((b) => `${b.el} ${b.mt}`)).toEqual(['flat-list-item 0', 'ref-uploading 6', 'flat-list-item 10', 'font-semibold 32', 'ref-uploading 6', 'P 10'])
})

test('a picture with no caption ends its block: no empty line under it', async ({ page }) => {
	await page.goto('/#/solo/part:pictureview')
	const pictures = page.locator('.pm-doc .ref-picture')
	await expect(pictures).toHaveCount(2)
	await expect(page.locator('.pm-doc .ref-picture-frame .parasol-action-bar')).toHaveCount(2)
	/** How far the block goes on past the picture, and past its caption. */
	const under = (i: number) =>
		pictures.nth(i).evaluate((el) => {
			const end = (of: Element) => Math.round(el.getBoundingClientRect().bottom - of.getBoundingClientRect().bottom)
			const gap = el.querySelector('.ref-caption')!.getBoundingClientRect().top - el.querySelector('img')!.getBoundingClientRect().bottom
			return { gap, picture: end(el.querySelector('img')!), caption: end(el.querySelector('.ref-caption')!), spaces: getComputedStyle(el.querySelector('.ref-caption')!).whiteSpace }
		})
	expect((await under(0)).picture).toBe(0)
	const captioned = await under(1)
	expect(captioned.picture, 'room for the caption').toBeGreaterThan(10)
	expect(captioned.gap, 'no empty line over the caption either').toBeLessThan(12)
	expect(captioned.caption).toBe(0)
	expect(captioned.spaces).toBe('pre-wrap')
})
