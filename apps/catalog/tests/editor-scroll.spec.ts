import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'

// The editor's scrolling in a real browser, on the Pages section's long pages. The caret's
// whole block steps into view with 48px to spare, a held arrow key extends one smooth scroll instead
// of restarting it, reduced motion jumps, centring (for jumps) puts a block in the middle and says
// how long it takes, and undo reveals through the same scroller.

const blocks = (page: Page) => page.locator('.pm-doc > *')

async function open(page: Page, id: string) {
	await page.goto(`/#/pages/${id}`)
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:pages'))
	await page.reload()
	await expect(blocks(page).first()).toBeVisible({ timeout: 15_000 })
}

/** In the page: the editor's scroller. */
const SCROLLER = `(() => {
	for (let el = document.querySelector('.pm-doc').parentElement; el; el = el.parentElement) {
		const y = getComputedStyle(el).overflowY
		if ((y === 'auto' || y === 'scroll') && el.scrollHeight > el.clientHeight) return el
	}
	throw new Error('nothing scrolls')
})()`

/** The scroller's scrollTop, range and visible top and bottom, the caret's line and its text block. */
function measure(page: Page) {
	return page.evaluate((scroller) => {
		const sc = eval(scroller) as HTMLElement
		const top = sc.getBoundingClientRect().top + sc.clientTop
		const sel = window.getSelection()!
		const caret = sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null
		let block: Element | null = sel.focusNode instanceof Element ? sel.focusNode : (sel.focusNode?.parentElement ?? null)
		while (block && !/^(P|H[1-6]|PRE|LI)$/.test(block.tagName) && !block.parentElement?.classList.contains('pm-doc')) block = block.parentElement
		const b = block?.getBoundingClientRect()
		return {
			scrollTop: sc.scrollTop,
			max: sc.scrollHeight - sc.clientHeight,
			top,
			bottom: top + sc.clientHeight,
			caret: caret && caret.height ? { top: caret.top, bottom: caret.bottom } : null,
			block: b && { top: b.top, bottom: b.bottom },
		}
	}, SCROLLER)
}

/** Waits until the scroll stops moving. */
async function settle(page: Page) {
	let last = -1
	await expect
		.poll(async () => {
			const now = (await measure(page)).scrollTop
			const still = now === last
			last = now
			return still
		}, { intervals: [100] })
		.toBe(true)
}

/** Puts the caret at the start of the first block, the page scrolled to the top. */
async function toTop(page: Page) {
	await page.evaluate((scroller) => (eval(scroller) as HTMLElement).scrollTo({ top: 0, behavior: 'instant' }), SCROLLER)
	await blocks(page).first().click()
	await page.keyboard.press('Home')
	await settle(page)
}

test('arrowing down past the bottom brings the whole next block into view with 48px to spare', async ({ page }) => {
	await open(page, 'block-sampler')
	await toTop(page)
	let steps = 0
	let last = await measure(page)
	for (let i = 0; i < 150 && steps < 4; i++) {
		await page.keyboard.press('ArrowDown')
		await settle(page)
		const m = await measure(page)
		if (m.scrollTop === last.scrollTop) continue
		const by = m.scrollTop - last.scrollTop
		last = m
		// Steps that ran into the end of the page, or onto a picture (no caret line), say nothing.
		if (!m.caret || !m.block || m.scrollTop >= m.max - 1) continue
		steps++
		// The caret's line is in view with the margin below it.
		expect(m.caret.bottom).toBeLessThanOrEqual(m.bottom - 45)
		expect(m.caret.top).toBeGreaterThanOrEqual(m.top + 45)
		// A block that fits shows whole, its bottom at least 48px up from the edge.
		if (m.block.bottom - m.block.top <= m.bottom - m.top - 96) {
			expect(m.block.top).toBeGreaterThanOrEqual(m.top)
			expect(m.block.bottom).toBeLessThanOrEqual(m.bottom - 45)
		}
		// A step, not a creep of a pixel or two.
		expect(by).toBeGreaterThan(8)
	}
	expect(steps).toBeGreaterThan(0)
})

test('holding an arrow key scrolls smoothly on, never jumping back or restarting', async ({ page }) => {
	// From the heading over a book's run of page blocks (its passages): small blocks, one after another.
	await open(page, 'book-30755')
	const run = page.getByTestId('page-editor').locator('.ProseMirror > .pm-page').first()
	await run.scrollIntoViewIfNeeded()
	await run.locator('xpath=preceding-sibling::*[1]').click()
	await page.keyboard.press('End')
	await settle(page)
	// Sample the scroll every frame while the key repeats.
	await page.evaluate((scroller) => {
		const w = window as unknown as { samples: number[] }
		const sc = eval(scroller) as HTMLElement
		w.samples = []
		const tick = () => {
			w.samples.push(sc.scrollTop)
			if (w.samples.length < 600) requestAnimationFrame(tick)
		}
		requestAnimationFrame(tick)
	}, SCROLLER)
	// macOS's fastest key repeat: a key every 30ms, for most of the run's 43 page blocks.
	for (let i = 0; i < 40; i++) {
		await page.keyboard.press('ArrowDown')
		await page.waitForTimeout(30)
	}
	await settle(page)
	const samples = await page.evaluate(() => (window as unknown as { samples: number[] }).samples)
	const moves = samples.slice(1).map((s, i) => s - samples[i])
	const m = await measure(page)
	expect(m.scrollTop).toBeGreaterThan(samples[0] + 200)
	// Only ever down: a fight between two scrolls would go back.
	expect(Math.min(...moves)).toBeGreaterThanOrEqual(-0.5)
	// Smooth: no frame jumps more than a third of the view.
	expect(Math.max(...moves)).toBeLessThan((m.bottom - m.top) / 3)
	// The caret (or the block selected whole: a picture, a page block) ends in view with room to spare.
	const node = await page.evaluate(() => {
		const el = document.querySelector('.ProseMirror-selectednode')
		const r = el?.getBoundingClientRect()
		return r ? { top: r.top, bottom: r.bottom } : null
	})
	const at = (m.caret ?? m.block ?? node)!
	expect(at.top).toBeGreaterThanOrEqual(m.top)
	expect(at.bottom).toBeLessThanOrEqual(m.bottom - 45)
})

test('with reduced motion the step jumps at once', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' })
	await open(page, 'book-30755')
	await toTop(page)
	const start = (await measure(page)).scrollTop
	for (let i = 0; i < 80; i++) {
		await page.keyboard.press('ArrowDown')
		// A frame after the key, the page is already where it ends up.
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)))
		const now = (await measure(page)).scrollTop
		if (now === start) continue
		await page.waitForTimeout(250)
		expect((await measure(page)).scrollTop).toBe(now)
		return
	}
	throw new Error('the page never scrolled')
})

test('centering puts a block in the middle and returns how long it takes', async ({ page }) => {
	await open(page, 'book-30755')
	await toTop(page)
	const file = new URL('../../../packages/editor/src/extensions/scroll/scroll.ts', import.meta.url).pathname
	const { duration, at } = await page.evaluate(async (file) => {
		const { scrollToElement } = await import(/* @vite-ignore */ '/@fs' + file)
		const doc = document.querySelector('.pm-doc')!
		const at = Math.floor(doc.children.length / 2)
		return { duration: scrollToElement(doc.children[at], { mode: 'centre' }) as number, at }
	}, file)
	// 120ms + 7√px, at most 350ms.
	expect(duration).toBeGreaterThan(120)
	expect(duration).toBeLessThanOrEqual(350)
	await settle(page)
	const m = await measure(page)
	const box = (await blocks(page).nth(at).boundingBox())!
	expect(Math.abs(box.y + box.height / 2 - (m.top + m.bottom) / 2)).toBeLessThanOrEqual(2)
})

test('undo far down the page jumps back to the change, 30% in, through the same scroller', async ({ page }) => {
	await open(page, 'book-30755')
	await toTop(page)
	await page.keyboard.type('Zz')
	await page.evaluate((scroller) => (eval(scroller) as HTMLElement).scrollTo({ top: 3000, behavior: 'instant' }), SCROLLER)
	await page.keyboard.press('ControlOrMeta+z')
	await expect(blocks(page).first()).not.toContainText('Zz')
	const m = await measure(page)
	expect(Math.abs(m.caret!.top - m.top - (m.bottom - m.top) * 0.3)).toBeLessThanOrEqual(4)
})

markKnown()

test('the find bar sits at the top of the pane, whether or not the page is long enough to scroll', async ({ page }) => {
	await page.goto('/#/solo/part:find')
	await expect(blocks(page).first()).toBeVisible({ timeout: 15_000 })
	const below = () =>
		page.evaluate(() => {
			let pane = document.querySelector('.pm-doc')!.parentElement!
			while (getComputedStyle(pane).overflowY !== 'auto') pane = pane.parentElement!
			return {
				scrolls: pane.scrollHeight > pane.clientHeight,
				bar: Math.round(document.querySelector('.pm-find-bar')!.getBoundingClientRect().top - pane.getBoundingClientRect().top),
			}
		})
	await blocks(page).last().click()
	await page.keyboard.press('ControlOrMeta+f')
	await expect(page.getByTestId('find-bar')).toBeVisible()
	expect(await below()).toEqual({ scrolls: false, bar: 8 })
	await page.keyboard.press('Escape')
	for (let i = 0; i < 12; i++) await page.keyboard.press('Enter')
	await page.keyboard.press('ControlOrMeta+f')
	await expect(page.getByTestId('find-bar')).toBeVisible()
	expect(await below()).toEqual({ scrolls: true, bar: 8 })
})
