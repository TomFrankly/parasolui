/**
 * A long table's, list's and board column's scroll position moves only by what the user does: after a jump, a wheel flick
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

/** Each layout's own scroller; the gallery's lines are the only ones left to the browser's anchoring. */
const SCROLLERS = { table: '.dv-scroll', list: '.dv-list', board: '.dv-cards', gallery: '.dv-gallery' }

async function open(page: Page, kind: keyof typeof SCROLLERS = 'table') {
	await page.goto(`/#/perf?rows=${ROWS}&kind=${kind}`)
	const scroller = page.locator(SCROLLERS[kind]).first()
	await expect(scroller.locator('[data-row-id]').first()).toBeVisible({ timeout: 30_000 })
	return scroller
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

for (const kind of Object.keys(SCROLLERS) as (keyof typeof SCROLLERS)[]) test.describe(`a ${ROWS.toLocaleString('en-US')}-row ${kind}`, () => {
	test.describe.configure({ timeout: 60_000 })

	test('a jump stays where it was set while the rows there are drawn', async ({ page }) => {
		const scroller = await open(page, kind)
		for (const to of [50_000, 800_000, 12_000_000]) {
			await scroller.evaluate((el, to) => (el.scrollTop = to), to)
			expect(await watch(scroller), `set to ${to}`).toEqual(Array(WATCH_FRAMES).fill(to))
		}
	})

	test('a wheel flick from the top scrolls by the wheel and stops', async ({ page }) => {
		const scroller = await open(page, kind)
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
		const scroller = await open(page, kind)
		const m = await scroller.evaluate((el) => ({ gutter: el.offsetWidth - el.clientWidth, track: el.clientHeight, range: el.scrollHeight - el.clientHeight }))
		expect(m.gutter, 'the scroller shows a scroll bar').toBeGreaterThan(0)
		const box = (await scroller.boundingBox())!
		const x = box.x + box.width - m.gutter / 2
		const y = box.y + m.gutter / 2
		const drag = 200
		await page.mouse.move(x, y)
		await page.mouse.down()
		for (let step = 1; step <= 10; step++) await page.mouse.move(x, y + (drag * step) / 10)
		const seen = await watch(scroller)
		const [settling, held] = [seen.slice(0, 2), seen.slice(2)]
		await page.mouse.up()
		const top = await stillAt(scroller)
		// Chromium itself places the thumb's scroll again a frame or two after its last move, a px or two off at this height.
		for (const at of settling) expect(Math.abs(at - top), 'as the thumb stops').toBeLessThanOrEqual(2)
		expect(held, 'while the thumb is held').toEqual(Array(WATCH_FRAMES - 2).fill(top))
		// The thumb is a few px long at this height: the list's place is the pointer's along the track.
		const thumbAtMost = m.gutter * 2
		expect(top).toBeGreaterThanOrEqual(Math.floor((drag / m.track) * m.range))
		expect(top).toBeLessThanOrEqual(Math.ceil((drag / (m.track - thumbAtMost)) * m.range))
		expect(await watch(scroller)).toEqual(Array(WATCH_FRAMES).fill(top))
	})
})

test.describe("a table's column menu", () => {
	test.describe.configure({ timeout: 60_000 })

	for (const at of [20_000, 12_000_000]) {
		test(`leaves the rows where they are as it opens and closes, scrolled to ${at.toLocaleString('en-US')} px`, async ({ page }) => {
			const scroller = await open(page)
			await scroller.evaluate((el, to) => (el.scrollTop = to), at)
			await stillAt(scroller)
			const header = page.getByTestId('header-menu-no')
			const menu = page.locator('[data-slot="dropdown-menu-content"]')
			const still = async (when: string) => expect(await watch(scroller), when).toEqual(Array(WATCH_FRAMES).fill(at))
			const at0 = (await header.boundingBox())!
			const opened = async () => {
				// By place: Playwright's own click scrolls to the element first.
				await page.mouse.click(at0.x + 30, at0.y + at0.height / 2)
				await expect(menu).toBeVisible()
				await still('opened')
			}
			await opened()
			await page.keyboard.press('Escape')
			await expect(menu).toHaveCount(0)
			await expect(header).toBeFocused()
			await still('closed with Escape')
			await opened()
			const box = (await scroller.boundingBox())!
			await page.mouse.click(box.x + box.width - 60, box.y + box.height - 60)
			await expect(menu).toHaveCount(0)
			await still('closed by a click away')
			await opened()
			await page.getByTestId('freeze-no').click()
			await expect(menu).toHaveCount(0)
			await still('an item picked')
			for (const [key, to] of [['Tab', 'header-menu-type'], ['Shift+Tab', 'header-menu-name']] as const) {
				await opened()
				await page.keyboard.press(key)
				await expect(menu).toHaveCount(0)
				await expect(page.getByTestId(to)).toBeFocused()
				await still(`closed with ${key}`)
			}
		})
	}
})

test.describe('a table of rows that wrap onto one to three lines', () => {
	test.describe.configure({ timeout: 60_000 })
	/** Into the rows that wrap, when only the second half's do. */
	const JUMP = 120_000
	const TICK = 100

	async function openWrapped(page: Page, wrap: '1' | 'half') {
		await page.goto(`/#/perf?rows=5000&kind=table&wrap=${wrap}`)
		await expect(page.locator('.dv-scroll [data-row-id]').first()).toBeVisible({ timeout: 30_000 })
		return page.locator('.dv-scroll')
	}

	/** Waits until the scroll position and every drawn row have held still for a few frames, and returns the scroll position. */
	async function settled(scroller: Locator) {
		let last = -1
		await expect
			.poll(async () => {
				last = await scroller.evaluate(async (el) => {
					const at = () => el.scrollTop + [...el.querySelectorAll('.dv-row[data-row-id]')].map((r) => r.getBoundingClientRect().top).join()
					const a = at()
					for (let i = 0; i < 5; i++) await new Promise((r) => requestAnimationFrame(r))
					return a === at() ? el.scrollTop : -1
				})
				return last >= 0
			})
			.toBe(true)
		return last
	}

	/** Jumps, then wheels up `ticks` times; with `check`, each tick, checks the rows on the screen moved by the tick. */
	async function jumpAndWheelUp(page: Page, scroller: Locator, ticks: number, check: boolean) {
		await scroller.evaluate((el, to) => (el.scrollTop = to), JUMP)
		const from = await settled(scroller)
		const box = (await scroller.boundingBox())!
		const x = box.x + box.width / 2
		const y = box.y + box.height / 2
		await page.mouse.move(x, y)
		const under = () =>
			page.evaluate(([x, y]) => {
				const row = document.elementFromPoint(x, y)?.closest<HTMLElement>('.dv-row[data-row-id]')
				return { id: row?.dataset.rowId ?? '', top: row?.getBoundingClientRect().top ?? NaN }
			}, [x, y])
		const topOf = (id: string) => page.evaluate((id) => document.querySelector(`.dv-scroll .dv-row[data-row-id="${id}"]`)?.getBoundingClientRect().top ?? NaN, id)
		for (let i = 1; i <= ticks; i++) {
			const before = await under()
			await page.mouse.wheel(0, -TICK)
			expect(await settled(scroller), `tick ${i}`).toBe(from - i * TICK)
			if (check) expect(Math.abs((await topOf(before.id)) - (before.top + TICK)), `tick ${i}: ${before.id} moved by the tick`).toBeLessThan(1)
		}
	}

	test('after a jump, each wheel tick up moves the rows on the screen by the tick', async ({ page }) => {
		await jumpAndWheelUp(page, await openWrapped(page, '1'), 20, true)
	})

	/** In the page: after each frame is painted (a task after the frame's callbacks), `sample` runs, until `stop` is set on window. */
	const everyPaint = (page: Page) =>
		page.evaluate(() => {
			const w = window as unknown as { __painted: () => Promise<void> }
			w.__painted = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
		})

	test('after a jump, the row in the middle of the screen stays still in every frame while the rows around it are drawn', async ({ page }) => {
		const scroller = await openWrapped(page, '1')
		await everyPaint(page)
		for (const to of [30_000, JUMP, 250_000]) {
			const moves = await scroller.evaluate(async (el, to) => {
				const painted = (window as unknown as { __painted: () => Promise<void> }).__painted
				el.scrollTop = to
				await painted()
				const box = el.getBoundingClientRect()
				const mid = box.top + box.height / 2
				const row = [...el.querySelectorAll<HTMLElement>('.dv-row[data-row-id]')].find((r) => r.getBoundingClientRect().top <= mid && r.getBoundingClientRect().bottom > mid)!
				const top = () => el.querySelector(`.dv-row[data-row-id="${row.dataset.rowId}"]`)?.getBoundingClientRect().top ?? NaN
				const first = top()
				const moved: number[] = []
				for (let i = 0; i < 30; i++) {
					await painted()
					if (Math.abs(top() - first) > 0.5) moved.push(Math.round(top() - first))
				}
				return moved
			}, to)
			expect(moves, `after a jump to ${to}`).toEqual([])
		}
	})

	test('a wheel scroll up never paints a frame with the rows moved back down the screen', async ({ page }) => {
		const scroller = await openWrapped(page, '1')
		await everyPaint(page)
		await scroller.evaluate((el, to) => (el.scrollTop = to), JUMP)
		await settled(scroller)
		const box = (await scroller.boundingBox())!
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
		// Each painted frame, the row in the middle of the last one: scrolling up, it may only move down the screen.
		await scroller.evaluate((el) => {
			const w = window as unknown as { __painted: () => Promise<void>; __back: number[]; __stop: boolean }
			w.__back = []
			w.__stop = false
			const box = el.getBoundingClientRect()
			const mid = box.top + box.height / 2
			const middle = () => {
				const row = [...el.querySelectorAll<HTMLElement>('.dv-row[data-row-id]')].find((r) => r.getBoundingClientRect().top <= mid && r.getBoundingClientRect().bottom > mid)
				return row && { id: row.dataset.rowId!, top: row.getBoundingClientRect().top }
			}
			void (async () => {
				for (let last = middle(); !w.__stop; await w.__painted()) {
					const now = el.querySelector(`.dv-row[data-row-id="${last?.id}"]`)?.getBoundingClientRect().top
					if (last && now !== undefined && now < last.top - 0.5) w.__back.push(Math.round(now - last.top))
					last = middle()
				}
			})()
		})
		for (let i = 0; i < 20; i++) {
			await page.mouse.wheel(0, -TICK)
			await page.waitForTimeout(120)
		}
		const back = await page.evaluate(() => {
			const w = window as unknown as { __back: number[]; __stop: boolean }
			w.__stop = true
			return w.__back
		})
		expect(back).toEqual([])
	})

	test('typing a search key by key never paints a frame with rows drawn over each other', async ({ page }) => {
		const scroller = await openWrapped(page, 'half')
		await everyPaint(page)
		await page.getByRole('button', { name: 'Search this view' }).click()
		// Each painted frame, the drawn rows in order: one starting above where the one before it ends is drawn over it.
		await scroller.evaluate((el) => {
			const w = window as unknown as { __painted: () => Promise<void>; __over: string[]; __stop: boolean }
			w.__over = []
			w.__stop = false
			void (async () => {
				while (!w.__stop) {
					let prev: DOMRect | null = null
					for (const r of el.querySelectorAll<HTMLElement>('.dv-body .dv-row[data-row-id]')) {
						const b = r.getBoundingClientRect()
						if (prev && b.top < prev.bottom - 1) w.__over.push(`${r.dataset.rowId} by ${Math.round(prev.bottom - b.top)}px`)
						prev = b
					}
					await w.__painted()
				}
			})()
		})
		// Each key keeps some of the rows on the screen and moves them up past others.
		for (const key of '4321') {
			await page.keyboard.press(key === ' ' ? 'Space' : key)
			await page.waitForTimeout(150)
		}
		await settled(scroller)
		const over = await page.evaluate(() => {
			const w = window as unknown as { __over: string[]; __stop: boolean }
			w.__stop = true
			return w.__over
		})
		expect(over).toEqual([])
	})

	test('searched down to one row and cleared, the table starts at its first row', async ({ page }) => {
		// The first rows drawn are one line: the wrapped rows jumped to count taller than the rows above them, which are held.
		const scroller = await openWrapped(page, 'half')
		await jumpAndWheelUp(page, scroller, 15, false)
		await page.getByRole('button', { name: 'Search this view' }).click()
		const search = page.getByRole('searchbox')
		await search.fill('Work 4321')
		await expect(page.locator('.dv-scroll [data-row-id]')).toHaveCount(1)
		// The browser takes the scroll position to the top, or as near as the one row leaves it.
		const top = await stillAt(scroller)
		expect(top).toBeLessThanOrEqual(1)
		await search.fill('')
		await expect(page.locator('.dv-scroll [data-row-id="p1"]')).toBeVisible()
		expect(await watch(scroller)).toEqual(Array(WATCH_FRAMES).fill(top))
		const first = await page.evaluate(() => {
			const sc = document.querySelector('.dv-scroll')!.getBoundingClientRect()
			return [...document.querySelectorAll<HTMLElement>('.dv-scroll .dv-row[data-row-id]')].find((r) => r.getBoundingClientRect().bottom > sc.top + 40)?.dataset.rowId
		})
		expect(first).toBe('p1')
	})
})
