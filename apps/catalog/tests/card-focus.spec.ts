import { expect, test, type Page } from '@playwright/test'
import { STARTER } from './views-helpers'

// A card's box lands on fractions of a pixel in a grid that doesn't divide evenly, so its ring is measured at several widths.

const card = (page: Page, row: string) => page.locator(`[data-testid="card"][data-row-id="${row}"]`)

async function open(page: Page, name: string) {
	await page.route('**/__catalog/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.clear())
	await page.reload()
	await page.locator('.parasol-desktop').getByText(name, { exact: true }).first().click()
	await expect(page.getByTestId('card').first()).toBeVisible()
}

/** What the card's look is made of: its border, its ring (box-shadow) and its fill. */
const look = (page: Page, row: string) =>
	card(page, row).evaluate((el) => {
		const s = getComputedStyle(el)
		return { border: [s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor, s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth], ring: s.boxShadow, fill: s.backgroundColor }
	})

/**
 * How thick the ring is on each side, in device pixels, read off a screenshot: across each edge, at
 * a few points along it, the sum of how near each pixel is to the ring's color. A side drawn a pixel
 * thicker or thinner (or blurred over two) sums differently.
 */
async function ringSides(page: Page, row: string, flush = false) {
	const el = card(page, row)
	// In the middle of the list, or scrolled flush against its top edge (as a reveal can leave it).
	// Scrolled again until it stays put: a view re-anchors its rows as the side peek opens and closes.
	const placed = await el.evaluate(async (e, flush) => {
		let list = e.parentElement!
		while (getComputedStyle(list).overflowY === 'visible') list = list.parentElement!
		const offset = () => e.getBoundingClientRect().top - list.getBoundingClientRect().top
		for (let tries = 0; tries < 10; tries++) {
			e.scrollIntoView({ block: 'center', behavior: 'instant' })
			if (flush) list.scrollTo({ top: list.scrollTop + offset(), behavior: 'instant' })
			let last = ''
			for (let still = 0; still < 3; ) {
				await new Promise(requestAnimationFrame)
				const r = JSON.stringify(e.getBoundingClientRect())
				still = r === last ? still + 1 : 0
				last = r
			}
			const top = offset()
			const bottom = list.getBoundingClientRect().bottom - e.getBoundingClientRect().bottom
			// A list that doesn't scroll (a short board column) has no flush place: the middle one stands.
			if (flush && list.scrollHeight <= list.clientHeight) return top >= 2 && bottom >= 2
			// Within a pixel: scrollTop is whole device pixels, the card's top often isn't.
			if (flush ? Math.abs(top) <= 1 : top >= 2 && bottom >= 2) return true
		}
		return false
	}, flush)
	expect(placed, flush ? 'the card is flush with the list top' : 'the card is in the list, clear of its edges').toBe(true)
	const box = (await el.boundingBox())!
	const ring = await el.evaluate((e) => getComputedStyle(e).borderTopColor)
	const pad = 6
	const clip = { x: box.x - pad, y: box.y - pad, width: box.width + 2 * pad, height: box.height + 2 * pad }
	const buf = await page.screenshot({ clip })
	if (process.env.SHOTS) (await import('node:fs')).writeFileSync(`${process.env.SHOTS}/${row}-${clip.width}-${Date.now()}.png`, buf)
	const shot = buf.toString('base64')
	return page.evaluate(
		async ({ shot, ring, clip, pad }) => {
			const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob())
			const k = img.width / clip.width
			const g = new OffscreenCanvas(img.width, img.height).getContext('2d')!
			g.drawImage(img, 0, 0)
			const px = g.getImageData(0, 0, img.width, img.height).data
			const [r0, g0, b0] = ring.match(/\d+/g)!.map(Number)
			const at = (x: number, y: number) => {
				const p = (y * img.width + x) * 4
				return [px[p], px[p + 1], px[p + 2]]
			}
			const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
			// One line across an edge, from outside the card (pad px out) to 3px inside: how much ring it crosses.
			const across = (pts: [number, number][]) => {
				const far = dist(at(...pts[0]), [r0, g0, b0])
				return pts.reduce((sum, p) => sum + Math.max(0, 1 - dist(at(...p), [r0, g0, b0]) / far), 0)
			}
			const span = Math.round((pad + 3) * k)
			const W = img.width
			const H = img.height
			const sides = { top: [] as number[], right: [] as number[], bottom: [] as number[], left: [] as number[] }
			for (const f of [0.3, 0.5, 0.7]) {
				const x = Math.round(W * f)
				const y = Math.round(H * f)
				sides.top.push(across(Array.from({ length: span }, (_, i) => [x, i])))
				sides.bottom.push(across(Array.from({ length: span }, (_, i) => [x, H - 1 - i])))
				sides.left.push(across(Array.from({ length: span }, (_, i) => [i, y])))
				sides.right.push(across(Array.from({ length: span }, (_, i) => [W - 1 - i, y])))
			}
			// The median of the points on each side.
			const mid = (v: number[]) => v.sort((a, b) => a - b)[1] / k
			return { top: mid(sides.top), right: mid(sides.right), bottom: mid(sides.bottom), left: mid(sides.left) }
		},
		{ shot, ring, clip, pad },
	)
}

function even(sides: Record<string, number>, what: string) {
	const v = Object.values(sides)
	expect(Math.max(...v) - Math.min(...v), `${what}: the ring is as thick on every side ${JSON.stringify(sides)}`).toBeLessThan(0.35)
}

for (const [kind, name, step] of [['gallery', STARTER.Gallery, 'ArrowRight'], ['board', STARTER.Board, 'ArrowDown']] as const) {
	test(`a ${kind} card the keys are on looks the same with the side peek open and closed`, async ({ page }) => {
		await open(page, name)
		const first = await page.getByTestId('card').first().getAttribute('data-row-id')
		// A click opens the card's page in the side peek.
		await card(page, first!).click()
		await expect(page.getByTestId('item-page')).toBeVisible()
		const opened = await look(page, first!)
		await page.getByTestId('page-title').blur()
		await page.keyboard.press('Escape')
		await expect(page.getByTestId('item-page')).toHaveCount(0)
		const closed = await look(page, first!)
		expect(opened, 'the card has one look with its page open or closed').toEqual(closed)
		// Stepped to with the arrows, the next card looks the same as well.
		await page.keyboard.press(step)
		const next = (await page.locator('[data-testid="card"][aria-selected="true"]').getAttribute('data-row-id'))!
		expect(next).not.toBe(first)
		const stepped = await look(page, next)
		expect(stepped).toEqual(closed)
	})
}

for (const scale of [1, 2]) {
	test.describe(`at ${scale}x`, () => {
		test.use({ deviceScaleFactor: scale })
		for (const [kind, name] of [['gallery', STARTER.Gallery], ['board', STARTER.Board]] as const) {
			test(`a selected ${kind} card's ring is even on all four sides at any width`, async ({ page }) => {
				await open(page, name)
				const row = (await page.getByTestId('card').nth(4).getAttribute('data-row-id'))!
				// Only the ring is measured: a picture on the cover, under the card's top edge, could be near
				// its color, and a card at the list's edge is under its edge fade.
				await page.addStyleTag({ content: '.parasol-record-card-cover > * { visibility: hidden } [data-fade-top], [data-fade-bottom] { mask-image: none !important }' })
				await card(page, row).click()
				await expect(page.getByTestId('item-page')).toBeVisible()
				// Widths that put the cards on fractions of a pixel, with the peek open and closed.
				for (const width of [1280, 1237, 1111]) {
					await page.setViewportSize({ width, height: 800 })
					await page.waitForTimeout(100)
					even(await ringSides(page, row), `${width}px wide, peek open`)
					even(await ringSides(page, row, true), `${width}px wide, peek open, flush with the list's top`)
				}
				await page.getByTestId('page-title').blur()
				await page.keyboard.press('Escape')
				await expect(page.getByTestId('item-page')).toHaveCount(0)
				for (const width of [1280, 1237, 1111]) {
					await page.setViewportSize({ width, height: 800 })
					await page.waitForTimeout(100)
					even(await ringSides(page, row), `${width}px wide, peek closed`)
					even(await ringSides(page, row, true), `${width}px wide, peek closed, flush with the list's top`)
				}
			})
		}
	})
}
