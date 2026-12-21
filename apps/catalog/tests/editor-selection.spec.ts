// The boxes behind selected blocks, measured over a page with a block of every kind (jsdom lays
// nothing out; packages/editor/src/core/block-boxes.test.ts checks which blocks share a box): no two
// touch, a block and what's nested under it are one even box, nothing is cut off or scrolls the page
// sideways, and a list's numbers stand clear of the box's edge.
import { expect, test, type Page } from '@playwright/test'
import type { EditorView } from 'prosemirror-view'
import { callout, columns, everyBlock, nested, numbers, p, row, toggle } from './every-block'

type Json = (typeof everyBlock)[number]
type Rect = { top: number; bottom: number; left: number; right: number }
type Api = { view: EditorView; select: (view: EditorView, positions: number[]) => void }
const SLIVER = 1.99

async function open(page: Page, blocks: Json[], vars: Record<string, string> = {}) {
	await page.addInitScript(() => performance.setResourceTimingBufferSize(100000))
	await page.goto('/#/editor-bench?blocks=10')
	await expect(page.getByTestId('editor-bench')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 })
	await page.evaluate(
		async ({ blocks, vars }) => {
			// The editor and its selection, as the page loaded them.
			const find = (s: string) => performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes(s))!
			const { editorIn } = await import(/* @vite-ignore */ find('/editor/src/ui/editor-registry.ts'))
			const { selectBlocks } = await import(/* @vite-ignore */ find('/extensions/box-select/state.ts'))
			const view: EditorView = editorIn(document)
			;(window as unknown as { __sel: Api }).__sel = { view, select: selectBlocks }
			for (const [k, v] of Object.entries(vars)) view.dom.parentElement!.style.setProperty(k, v)
			view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, blocks.map((b) => view.state.schema.nodeFromJSON(b))))
			for (const c of document.querySelectorAll<HTMLElement>('.pm-toggle:not(.is-open) > .pm-toggle-chevron')) c.click()
			await document.fonts.ready
		},
		{ blocks, vars },
	)
}

/** Selects the blocks of the page, or of the `nth` container matching `inside`, that `only` lists (all of them unless given). */
const select = (page: Page, { inside, only }: { inside?: string; only?: number[] } = {}) =>
	page.evaluate(
		async ({ inside, only }) => {
			const { view, select } = (window as unknown as { __sel: Api }).__sel
			const root = inside ? view.dom.querySelector(inside)! : view.dom
			const starts: number[] = []
			for (const el of root.children) {
				const pos = view.posAtDOM(el, 0)
				const $pos = view.state.doc.resolve(pos)
				const at = inside ? view.state.doc.resolve(view.posAtDOM(root, 0)).depth : 0
				starts.push($pos.depth > at ? $pos.before(at + 1) : pos)
			}
			if (!inside) {
				starts.length = 0
				view.state.doc.forEach((_n, pos) => void starts.push(pos))
			}
			view.focus()
			select(view, only ? only.map((i) => starts[i]) : starts)
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
		},
		{ inside, only },
	)

const boxes = (page: Page): Promise<Rect[]> =>
	page.evaluate(() =>
		[...document.querySelectorAll('.pm-block-boxes > div')].map((el) => {
			const { top, bottom, left, right } = el.getBoundingClientRect()
			return { top, bottom, left, right }
		}),
	)

function expectApart(list: Rect[]) {
	for (let i = 1; i < list.length; i++) expect(list[i].top - list[i - 1].bottom, `between box ${i - 1} and ${i}`).toBeGreaterThanOrEqual(SLIVER)
}

/** The colors of one column of device pixels at `x`, from `top` to `bottom`, from a picture of the whole window (a clipped one is resampled at a fractional scale). */
async function strip(page: Page, x: number, top: number, bottom: number): Promise<string[]> {
	const png = await page.screenshot()
	return page.evaluate(
		async ({ src, x, top, bottom }) => {
			const img = new Image()
			img.src = src
			await img.decode()
			const k = img.width / innerWidth
			const c = document.createElement('canvas')
			;[c.width, c.height] = [img.width, img.height]
			const g = c.getContext('2d')!
			g.drawImage(img, 0, 0)
			const [from, to] = [Math.round(top * k), Math.round(bottom * k)]
			const d = g.getImageData(Math.round(x * k), from, 1, to - from).data
			return Array.from({ length: to - from }, (_, y) => d.slice(y * 4, y * 4 + 3).join())
		},
		{ src: `data:image/png;base64,${png.toString('base64')}`, x, top, bottom },
	)
}

/** The most any channel differs, out of 255. One step is the browser's rounding from one tile of the page to the next; a seam in the faintest tint is over ten. */
const spread = (colors: string[]) => {
	const rgb = colors.map((c) => c.split(',').map(Number))
	return Math.max(...[0, 1, 2].map((i) => Math.max(...rgb.map((c) => c[i])) - Math.min(...rgb.map((c) => c[i]))))
}

for (const width of [1100, 393]) {
	test(`every kind of block, all selected, at ${width}px: no two boxes touch, none is cut off, and the page doesn’t scroll sideways`, async ({ page }) => {
		await page.setViewportSize({ width, height: 900 })
		await open(page, everyBlock)
		await select(page)
		const all = await boxes(page)
		const depths = everyBlock.filter((b) => !Number(b.attrs?.depth ?? 0)).length
		expect(all, 'one box for each block that isn’t nested').toHaveLength(depths)
		expectApart(all)
		for (const r of all) {
			expect(r.left).toBeGreaterThanOrEqual(0)
			expect(r.right).toBeLessThanOrEqual(width)
		}
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
		// The sizes: a paragraph is 32 on a 36 pitch, a row 28 on 30, reaching 6 past the text.
		expect(all[0].bottom - all[0].top).toBeCloseTo(32, 0)
		expect(all[1].top - all[0].top).toBeCloseTo(36, 0)
		const items = all.slice(10, 21)
		expect(items[1].bottom - items[1].top).toBeCloseTo(28, 0)
		expect(items[1].top - items[0].top).toBeCloseTo(30, 0)
		const text = await page.evaluate(() => document.querySelector('.pm-doc > p')!.getBoundingClientRect().left)
		expect(text - all[0].left).toBeCloseTo(6, 0)
	})
}

for (const inside of ['.pm-callout-body', '.pm-toggle-content', '.pm-column', 'blockquote']) {
	test(`blocks selected inside ${inside} keep their boxes apart`, async ({ page }) => {
		const inner = [p('One'), p('Two'), ...nested, ...numbers(3)]
		await open(page, [callout(...inner), toggle(...inner), columns(inner, inner), { type: 'blockquote', content: inner }])
		await select(page, { inside })
		const all = await boxes(page)
		expect(all).toHaveLength(8)
		expectApart(all)
	})
}

// 0.9, 1.1 and 1.8 are what the browser's zoom at 90% and 110% makes of a screen's 1 or 2.
for (const scale of [0.9, 1, 1.1, 1.5, 1.8, 2]) {
	test.describe(`at ${scale} device pixels`, () => {
		test.use({ deviceScaleFactor: scale })
		test('a row and what’s nested under it are one even box, with a sliver before the next', async ({ page }) => {
			await page.setViewportSize({ width: 1100, height: 1400 })
			await open(page, [...nested, row('bullet', 'With a block under it'), p('Under it', 1), row('bullet', 'Last')])
			await select(page)
			const all = await boxes(page)
			expect(all).toHaveLength(5)
			for (const r of all) {
				for (const x of [r.left + 3, r.right - 3]) expect(spread(await strip(page, x, r.top + 5, r.bottom - 5)), `one color down the box at ${x} from ${r.top}`).toBeLessThanOrEqual(1)
			}
			const [tint] = await strip(page, all[0].left + 20, all[0].top + 2, all[0].top + 4)
			for (let i = 1; i < all.length; i++) {
				const between = await strip(page, all[i].left + 40, all[i - 1].bottom - 2, all[i].top + 2)
				expect(between.some((c) => spread([c, tint]) > 5), `a sliver above box ${i}`).toBe(true)
			}
		})
	})
}

test('a nested row selected without its parent: its box starts at its own indent and holds what’s under it', async ({ page }) => {
	await open(page, nested)
	await select(page, { only: [1, 2] })
	const [box, ...rest] = await boxes(page)
	expect(rest).toHaveLength(0)
	const rows = await page.evaluate(() => [...document.querySelectorAll('.pm-doc > .flat-list-item')].slice(1, 3).map((el) => ({ left: el.getBoundingClientRect().left, bottom: el.getBoundingClientRect().bottom })))
	expect(rows[0].left - box.left).toBeCloseTo(6, 0)
	expect(box.bottom - rows[1].bottom).toBeCloseTo(1, 0)
})

test('the boxes follow an edit and a change of width', async ({ page }) => {
	await open(page, [p('A paragraph long enough to wrap onto more lines once the page is narrow. '.repeat(3)), ...nested.slice(0, 3), p('Last')])
	await select(page)
	const before = await boxes(page)
	const fits = () =>
		page.evaluate(() => {
			const first = document.querySelector('.pm-doc > p')!.getBoundingClientRect()
			const box = document.querySelector('.pm-block-boxes > div')!.getBoundingClientRect()
			return Math.abs(box.bottom - first.bottom - 3) < 0.6 && Math.abs(box.right - first.right - 6) < 0.6
		})
	await page.setViewportSize({ width: 600, height: 900 })
	await expect.poll(fits).toBe(true)
	expect((await boxes(page))[0].bottom).toBeGreaterThan(before[0].bottom)
	await page.keyboard.press('Shift+ArrowUp')
	await select(page, { only: [0, 1] })
	expect(await boxes(page)).toHaveLength(2)
	await page.keyboard.press('Escape')
	await page.keyboard.press('Escape')
	await page.locator('.pm-doc > p').last().click()
	await expect(page.locator('.pm-block-boxes')).toHaveCount(0)
})

test('high contrast: one outline for each box, none on the blocks', async ({ page }) => {
	await page.emulateMedia({ forcedColors: 'active' })
	await open(page, nested)
	await select(page)
	const outlines = (s: string) => page.locator(s).evaluateAll((els) => els.filter((el) => getComputedStyle(el).outlineStyle === 'solid').length)
	expect(await outlines('.pm-block-boxes > div')).toBe(3)
	expect(await outlines('.pm-doc > *')).toBe(0)
})

/** Each numbered row's number as drawn (the ::after's own width, held by its right edge), against its box and its text. */
const markers = (page: Page) =>
	page.evaluate(() => {
		const drawn = [...document.querySelectorAll('.pm-block-boxes > div')].map((el) => el.getBoundingClientRect())
		return [...document.querySelectorAll<HTMLElement>(".pm-doc .flat-list-item[data-kind='ordered']")].map((el) => {
			const r = el.getBoundingClientRect()
			const s = getComputedStyle(el, '::after')
			const right = r.right - parseFloat(s.right)
			const box = drawn.find((b) => b.top <= r.top + 4 && b.bottom >= r.bottom - 4)
			return { ordinal: el.dataset.ordinal!, right, pad: box ? right - parseFloat(s.width) - box.left : NaN, text: r.left + parseFloat(getComputedStyle(el).paddingLeft) - right }
		})
	})

const font = (f: string) => ({ '--parasol-editor-font': f })
// Each platform draws these in its own fonts. Verdana has the widths of DejaVu Sans, a Linux default and
// among the widest; spaced letters stand in for a system that rounds each one up to a whole pixel.
const LOOKS: Record<string, Record<string, string>> = {
	'the page’s text': {},
	'larger text': { '--parasol-editor-scale': '1.25' },
	'much larger text': { '--parasol-editor-scale': '2' },
	'smaller text': { '--parasol-editor-scale': '0.8125' },
	'bold text': { '--parasol-editor-weight': '700' },
	'the system font': font('system-ui'),
	'a monospaced font': font('Menlo, Consolas, monospace'),
	Georgia: font('Georgia, serif'),
	'a wide font': font('Verdana, "DejaVu Sans", sans-serif'),
	'a wide font, bold and larger': { ...font('Verdana, "DejaVu Sans", sans-serif'), '--parasol-editor-weight': '700', '--parasol-editor-scale': '1.25' },
	'letters rounded up': { 'letter-spacing': '0.5px' },
}
for (const [name, vars] of Object.entries(LOOKS)) {
	test(`numbers of 1 to 4 digits stand clear of the box’s edge, ones under ones: ${name}`, async ({ page }) => {
		await open(page, numbers(1001), vars)
		await select(page)
		const all = await markers(page)
		for (const n of ['1', '9', '10', '11', '88', '100', '888', '1000']) {
			const m = all.find((m) => m.ordinal === n)!
			expect(m.pad, `${n}. from the box’s edge`).toBeGreaterThanOrEqual(2.9)
			expect(m.text, `${n}. to its text`).toBeCloseTo(4, 0)
		}
		const right = (n: string) => all.find((m) => m.ordinal === n)!.right
		expect(right('9')).toBeCloseTo(right('10'), 1)
	})
}

test('the kit’s own font at its own size: numbered text starts where a bullet’s does', async ({ page }) => {
	await open(page, [row('bullet', 'Bullet'), ...numbers(11)])
	expect(new Set(await page.locator('.pm-doc > .flat-list-item').evaluateAll((els) => els.map((el) => getComputedStyle(el).paddingLeft)))).toEqual(new Set(['24px']))
})

test('a wide font’s numbers have their room from the first frame: the text never moves', async ({ page }) => {
	await page.addInitScript(() => {
		const seen: string[] = []
		;(window as unknown as { __starts: string[] }).__starts = seen
		addEventListener('DOMContentLoaded', () => {
			const style = document.createElement('style')
			style.textContent = '.pm-host { --parasol-editor-font: Verdana, "DejaVu Sans", sans-serif; --parasol-editor-scale: 1.25 }'
			document.head.append(style)
		})
		// A frame's callback sees what the frame before painted, so a row's own first one doesn't count.
		let row: Element | null = null
		const look = () => {
			const now = document.querySelector(".pm-doc > .flat-list-item[data-kind='ordered']")
			if (now && now === row) seen.push(getComputedStyle(now).paddingLeft)
			row = now
			requestAnimationFrame(look)
		}
		requestAnimationFrame(look)
	})
	await page.goto('/#/editor-bench?blocks=60')
	await expect(page.getByTestId('editor-bench')).toHaveAttribute('data-state', 'ready', { timeout: 60_000 })
	await page.waitForTimeout(300)
	const starts = await page.evaluate(() => (window as unknown as { __starts: string[] }).__starts)
	expect(starts.length).toBeGreaterThan(2)
	expect([...new Set(starts)], 'one start, in every frame').toHaveLength(1)
	expect(parseFloat(starts[0]), 'wider than the kit’s own').toBeGreaterThan(24)
})

test('nested letters and romans, and lists in a callout, a toggle and a column, stand clear too', async ({ page }) => {
	const inner = numbers(11)
	await open(page, [row('ordered', 'One'), ...numbers(28, 1), row('ordered', 'Under', 1), ...numbers(18, 2), callout(...inner), toggle(...inner), columns(inner, [p('Next')])])
	await select(page, { only: Array.from({ length: 18 }, (_, i) => 30 + i) })
	const romans = (await markers(page)).filter((m) => /^(viii|xviii|xiii)$/.test(m.ordinal))
	expect(romans).toHaveLength(3)
	for (const m of romans) expect(m.pad, m.ordinal).toBeGreaterThanOrEqual(2.9)
	for (const inside of ['.pm-callout-body', '.pm-toggle-content', '.pm-column']) {
		await select(page, { inside })
		const ten = (await markers(page)).find((m) => m.ordinal === '10' && !Number.isNaN(m.pad))!
		expect(ten.pad, `10. in ${inside}`).toBeGreaterThanOrEqual(2.9)
	}
})
