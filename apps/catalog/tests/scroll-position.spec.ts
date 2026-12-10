/**
 * A long table's scroll position moves only by what the user does: after a jump, a wheel flick
 * and a drag of the scroll bar's thumb, it stays where the input put it while the rows there are
 * drawn and measured. The table is taller than Chrome lets an element be (about 33.5 million px
 * headless), as the bench's largest tables are, so its gaps are cut short at that height.
 */
import { expect, test, type Locator, type Page } from '@playwright/test'

const ROWS = 1_000_000
/** Frames to watch the scroll position for after the input ends. */
const WATCH_FRAMES = 30

// Headless Chromium hides scroll bars unless asked to draw them, and the thumb is dragged here.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

async function open(page: Page) {
	await page.goto(`/#/perf?rows=${ROWS}&kind=table`)
	await expect(page.locator('.dv-scroll [data-row-id]').first()).toBeVisible({ timeout: 30_000 })
	return page.locator('.dv-scroll')
}

/** The scroll position on each of the next frames. */
function watch(scroller: Locator) {
	return scroller.evaluate(async (el, frames) => {
		const out: number[] = []
		for (let i = 0; i < frames; i++) {
			await new Promise((r) => requestAnimationFrame(r))
			out.push(el.scrollTop)
		}
		return out
	}, WATCH_FRAMES)
}

/** Waits until the scroll position has held still for a few frames, and returns it. */
async function stillAt(scroller: Locator) {
	let last = -1
	await expect
		.poll(async () => {
			const seen = await scroller.evaluate(async (el) => {
				const a = el.scrollTop
				for (let i = 0; i < 5; i++) await new Promise((r) => requestAnimationFrame(r))
				return a === el.scrollTop ? a : -1
			})
			last = seen
			return seen >= 0
		})
		.toBe(true)
	return last
}

test.describe(`a ${ROWS.toLocaleString('en-US')}-row table`, () => {
	test.describe.configure({ timeout: 60_000 })

	test('a jump stays where it was set while the rows there are drawn', async ({ page }) => {
		const scroller = await open(page)
		for (const to of [50_000, 800_000]) {
			await scroller.evaluate((el, to) => (el.scrollTop = to), to)
			expect(await watch(scroller), `set to ${to}`).toEqual(Array(WATCH_FRAMES).fill(to))
		}
	})

	test('a wheel flick from the top scrolls by the wheel and stops', async ({ page }) => {
		const scroller = await open(page)
		const box = (await scroller.boundingBox())!
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
		const ticks = 10
		// A fast flick's ticks each go further than the rows drawn past the screen.
		const delta = Math.round(box.height * 3)
		for (let i = 0; i < ticks; i++) await page.mouse.wheel(0, delta)
		expect(await stillAt(scroller)).toBe(ticks * delta)
		expect(await watch(scroller)).toEqual(Array(WATCH_FRAMES).fill(ticks * delta))
	})

	test('dragging the thumb puts the list where the thumb is, and it stays there', async ({ page }) => {
		const scroller = await open(page)
		const m = await scroller.evaluate((el) => ({ gutter: el.offsetWidth - el.clientWidth, track: el.clientHeight, range: el.scrollHeight - el.clientHeight }))
		expect(m.gutter, 'the scroller shows a scroll bar').toBeGreaterThan(0)
		const box = (await scroller.boundingBox())!
		const x = box.x + box.width - m.gutter / 2
		const y = box.y + m.gutter / 2
		const drag = 200
		await page.mouse.move(x, y)
		await page.mouse.down()
		for (let step = 1; step <= 10; step++) await page.mouse.move(x, y + (drag * step) / 10)
		const held = await watch(scroller)
		await page.mouse.up()
		const top = await stillAt(scroller)
		expect(held, 'while the thumb is held').toEqual(Array(WATCH_FRAMES).fill(top))
		// The thumb is a few px long at this height: the list's place is the pointer's along the track.
		const thumbAtMost = m.gutter * 2
		expect(top).toBeGreaterThanOrEqual(Math.floor((drag / m.track) * m.range))
		expect(top).toBeLessThanOrEqual(Math.ceil((drag / (m.track - thumbAtMost)) * m.range))
		expect(await watch(scroller)).toEqual(Array(WATCH_FRAMES).fill(top))
	})
})
