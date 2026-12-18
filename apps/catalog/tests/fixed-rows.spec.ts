/**
 * A long table with no wrapped column places each row at its row number × the row height: on the
 * first frame after a jump every row is where its number says, and under a real wheel flick and a
 * drag of the scroll bar's thumb the scroll position stays where the input put it and no frame the
 * browser shows has a blank band where rows should be. Turning a column's wrapping on measures rows
 * again, and turning it on or off keeps the row at the top of the screen there. The table is taller than Chrome lets an element be (about 33.5 million px headless).
 */
import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test'

const ROWS = 1_000_000
/** A compact row: one line and the rule under it, px. */
const ROW_H = 35
/** Frames to watch the scroll position for after the input ends. */
const WATCH_FRAMES = 30
/** The tallest blank band a frame may show in the table's body, px. */
const MAX_BLANK = 100

// Headless Chromium hides scroll bars unless asked to draw them, and the thumb is dragged here.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

/** Turns a column's wrapping on or off through its menu, as a user does. */
async function setWrap(page: Page, column: string, on: boolean) {
	await page.getByRole('columnheader', { name: column }).click()
	const item = page.getByRole('menuitemcheckbox', { name: 'Wrap text' })
	if ((await item.getAttribute('aria-checked')) !== String(on)) await item.click()
	await page.keyboard.press('Escape')
	await expect(item).toBeHidden()
}

async function open(page: Page, more = '') {
	await page.goto(`/#/perf?rows=${ROWS}&kind=table${more}`)
	await expect(page.locator('.dv-scroll [data-row-id]').first()).toBeVisible({ timeout: 30_000 })
	for (const column of ['Name', 'Medium']) await setWrap(page, column, false)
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

/** Each drawn row whose top in the body isn't its row number × the row height, or whose height isn't the row height. */
function misplaced(scroller: Locator) {
	return scroller.evaluate(
		(el, h) =>
			new Promise<string[]>((done) =>
				requestAnimationFrame(() => {
					// From the scroll position, not the body's box: a box that far down is read to the nearest 2 px.
					const body = el.getBoundingClientRect().top + el.clientTop - el.scrollTop + el.querySelector<HTMLElement>('.dv-body')!.offsetTop
					const off: string[] = []
					for (const row of el.querySelectorAll<HTMLElement>('.dv-body [role="row"][data-row-id]')) {
						const i = Number(row.getAttribute('aria-rowindex')) - 2
						const r = row.getBoundingClientRect()
						if (Math.abs(r.top - body - i * h) > 0.5 || Math.abs(r.height - h) > 0.5) off.push(`row ${i} at ${r.top - body}, ${r.height} tall`)
					}
					done(off)
				}),
			),
		ROW_H,
	)
}

/** The number of the row at the top of the table's body, under the header. */
function topRow(scroller: Locator) {
	return scroller.evaluate((el) => {
		const head = el.querySelector('[role="row"][aria-rowindex="1"]')!.getBoundingClientRect().bottom
		const rows = [...el.querySelectorAll('.dv-body [role="row"][data-row-id]')]
		const row = rows.find((r) => r.getBoundingClientRect().bottom > head + 1)
		return Number(row?.getAttribute('aria-rowindex') ?? -1) - 2
	})
}

/**
 * Records every frame the browser shows while `act` runs (the compositor's, which can scroll
 * before the page draws), and returns the tallest blank band in the table's body on each.
 */
async function blankBands(page: Page, scroller: Locator, act: () => Promise<void>) {
	const cdp: CDPSession = await page.context().newCDPSession(page)
	const frames: string[] = []
	cdp.on('Page.screencastFrame', (f) => {
		frames.push(f.data)
		void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
	})
	await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 })
	await act()
	await cdp.send('Page.stopScreencast')
	await cdp.detach()
	// The body below the header and right of the frozen gutter, in CSS px.
	const area = await scroller.evaluate((el) => {
		const s = el.getBoundingClientRect()
		const head = el.querySelector('[role="row"][aria-rowindex="1"]')!.getBoundingClientRect()
		const cell = el.querySelector('.dv-body [role="row"][data-row-id] [role="gridcell"]')!.getBoundingClientRect()
		return { x0: cell.left + 2, x1: s.left + el.clientWidth - 2, y0: head.bottom + 2, y1: s.top + el.clientHeight - 2, width: innerWidth }
	})
	return page.evaluate(
		async ({ frames, area }) => {
			const out: number[] = []
			for (const data of frames) {
				const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
				const k = img.width / area.width
				const canvas = new OffscreenCanvas(img.width, img.height)
				const g = canvas.getContext('2d')!
				g.drawImage(img, 0, 0)
				const [x0, x1, y0, y1] = [area.x0, area.x1, area.y0, area.y1].map((v) => Math.round(v * k))
				const px = g.getImageData(x0, y0, x1 - x0, y1 - y0).data
				const w = x1 - x0
				let run = 0
				let worst = 0
				for (let y = 0; y < y1 - y0; y++) {
					let blank = true
					for (let x = 0; x < w && blank; x++) {
						const p = (y * w + x) * 4
						blank = px[p] >= 240 && px[p + 1] >= 240 && px[p + 2] >= 240
					}
					run = blank ? run + 1 : 0
					worst = Math.max(worst, run / k)
				}
				out.push(Math.round(worst))
			}
			return out
		},
		{ frames, area },
	)
}

test.describe(`a ${ROWS.toLocaleString('en-US')}-row table with no wrapped column`, () => {
	test.describe.configure({ timeout: 90_000 })

	test('puts every row at its row number × the row height on the first frame of a jump', async ({ page }) => {
		const scroller = await open(page)
		for (const to of [50_000, 800_000, 20_000_000]) {
			await scroller.evaluate((el, to) => (el.scrollTop = to), to)
			expect(await misplaced(scroller), `jumped to ${to}`).toEqual([])
			expect(await watch(scroller), `jumped to ${to}`).toEqual(Array(WATCH_FRAMES).fill(to))
		}
	})

	test('a wheel flick from the top scrolls by the wheel and stops, with no blank frames', async ({ page }) => {
		const scroller = await open(page)
		const box = (await scroller.boundingBox())!
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
		const ticks = 10
		// A fast flick's ticks each go further than the rows drawn past the screen.
		const delta = Math.round(box.height * 3)
		const bands = await blankBands(page, scroller, async () => {
			for (let i = 0; i < ticks; i++) await page.mouse.wheel(0, delta)
			expect(await stillAt(scroller)).toBe(ticks * delta)
		})
		expect(bands.length).toBeGreaterThan(5)
		expect(bands.filter((b) => b > MAX_BLANK), `blank bands, px, of ${bands.length} frames`).toEqual([])
		expect(await watch(scroller)).toEqual(Array(WATCH_FRAMES).fill(ticks * delta))
		expect(await misplaced(scroller)).toEqual([])
	})

	test('dragging the thumb puts the list where the thumb is and it stays there, with no blank frames', async ({ page }) => {
		const scroller = await open(page)
		const m = await scroller.evaluate((el) => ({ gutter: el.offsetWidth - el.clientWidth, track: el.clientHeight, range: el.scrollHeight - el.clientHeight }))
		expect(m.gutter, 'the scroller shows a scroll bar').toBeGreaterThan(0)
		const box = (await scroller.boundingBox())!
		const x = box.x + box.width - m.gutter / 2
		const y = box.y + m.gutter / 2
		const drag = 200
		let held: number[] = []
		const bands = await blankBands(page, scroller, async () => {
			await page.mouse.move(x, y)
			await page.mouse.down()
			for (let step = 1; step <= 20; step++) await page.mouse.move(x, y + (drag * step) / 20)
			held = await watch(scroller)
			await page.mouse.up()
		})
		const top = await stillAt(scroller)
		expect(held, 'while the thumb is held').toEqual(Array(WATCH_FRAMES).fill(top))
		// The thumb is a few px long at this height: the list's place is the pointer's along the track.
		const thumbAtMost = m.gutter * 2
		expect(top).toBeGreaterThanOrEqual(Math.floor((drag / m.track) * m.range))
		expect(top).toBeLessThanOrEqual(Math.ceil((drag / (m.track - thumbAtMost)) * m.range))
		expect(bands.length).toBeGreaterThan(5)
		expect(bands.filter((b) => b > MAX_BLANK), `blank bands, px, of ${bands.length} frames`).toEqual([])
		expect(await watch(scroller)).toEqual(Array(WATCH_FRAMES).fill(top))
		expect(await misplaced(scroller)).toEqual([])
	})

	test('the row at the top of the screen stays there as wrapping turns on and off, far down the list', async ({ page }) => {
		const scroller = await open(page, '&long=1')
		for (const [at, on] of [
			[3_000_000, true],
			[6_000_000, false],
			[20_000, true],
			[20_000, false],
		] as const) {
			await scroller.evaluate((el, y) => (el.scrollTop = y), at)
			await stillAt(scroller)
			// Read with the column's menu open: opening and closing it focus the header, which scrolls on its own.
			await page.getByRole('columnheader', { name: 'Name' }).click()
			const item = page.getByRole('menuitemcheckbox', { name: 'Wrap text' })
			await expect(item).toHaveAttribute('aria-checked', String(!on))
			const before = await topRow(scroller)
			await item.click()
			await expect(item).toHaveAttribute('aria-checked', String(on))
			await stillAt(scroller)
			expect(await topRow(scroller), `wrapping ${on ? 'on' : 'off'} at ${at}`).toBe(before)
			await page.keyboard.press('Escape')
			await expect(item).toBeHidden()
		}
	})

	test('rows held in place while wrapped go back to their row number × the row height when wrapping turns off', async ({ page }) => {
		const scroller = await open(page, '&long=1')
		for (const at of [2_500, 20_000, 3_000_000]) {
			await setWrap(page, 'Name', true)
			await scroller.evaluate((el, y) => (el.scrollTop = y), at)
			await stillAt(scroller)
			const box = (await scroller.boundingBox())!
			await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
			// A scroll up over the wrapped rows: the rows drawn above are measured, and the ones on the screen held.
			for (let i = 0; i < 15; i++) await page.mouse.wheel(0, -100)
			await stillAt(scroller)
			await setWrap(page, 'Name', false)
			await stillAt(scroller)
			expect(await misplaced(scroller), `wrapping off at ${at}`).toEqual([])
			await expect(scroller).toHaveCSS('overflow-anchor', 'none')
		}
	})

	test('a long value grows its row once its column wraps, and the rows go back to their places when it stops', async ({ page }) => {
		const scroller = await open(page)
		const row = (id: string) => scroller.locator(`.dv-body [role="row"][data-row-id="${id}"]`)
		const name = scroller.locator('#dv-p3-name')
		await name.click({ position: { x: 20, y: 10 } })
		await page.keyboard.type(' and a title long enough to need several lines in its column'.repeat(4))
		// A click on another value keeps the name and types into that value (rule 89); Esc leaves it.
		await scroller.locator('#dv-p6-no').click()
		await expect(name.locator('.dv-edit')).toHaveCount(0)
		await page.keyboard.press('Escape')
		await expect(page.locator('.dv-edit')).toHaveCount(0)
		expect(await misplaced(scroller)).toEqual([])
		await setWrap(page, 'Name', true)
		// The table keeps its rows in place itself, wrapped or not, so the browser never anchors on a gap.
		await expect(scroller).toHaveCSS('overflow-anchor', 'none')
		await expect.poll(async () => (await row('p3').boundingBox())!.height).toBeGreaterThan(ROW_H * 2)
		// The rows under it move down by as much, with nothing between them.
		const [a, b] = [(await row('p3').boundingBox())!, (await row('p4').boundingBox())!]
		expect(b.y).toBeCloseTo(a.y + a.height, 0)
		await setWrap(page, 'Name', false)
		await expect(scroller).toHaveCSS('overflow-anchor', 'none')
		expect(await misplaced(scroller)).toEqual([])
		await scroller.evaluate((el) => (el.scrollTop = 800_000))
		expect(await misplaced(scroller)).toEqual([])
	})
})
