import { expect, test, type Page } from '@playwright/test'
import { STARTER, framesUntilSettled, sampleFrames, type Frame } from './views-helpers'

const SURFACE = { side: '[data-testid="item-page"]', center: '[data-testid="center-peek"]', page: '.dv-full' } as const
type OpenIn = keyof typeof SURFACE

/** The starter gallery, opening its pages in `openIn`, its cards in masonry columns with `masonry`. */
async function gallery(page: Page, openIn: OpenIn, masonry = false) {
	await page.route('**/__catalog/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.clear())
	await page.reload()
	await page.locator('.parasol-desktop').getByText(STARTER.Gallery, { exact: true }).first().click()
	await page.getByTestId('settings-toggle').click()
	await page.getByTestId('settings-layout').click()
	await page.getByTestId('layout-open-in').click()
	await page.getByTestId(`layout-open-in-${openIn}`).click()
	if (masonry) await page.getByTestId('cards-masonry').click()
	await page.getByTestId('settings-toggle').click()
}

const card = (page: Page, row = 'f1') => page.locator(`[data-testid="card"][data-row-id="${row}"]`)

/** Escape closes a page once focus is out of its title (the first Escape only leaves the title). */
async function escape(page: Page) {
	await page.getByTestId('page-title').blur()
	await page.keyboard.press('Escape')
}

/** The frames from the first one that shows the page: each shows it whole, as the settled one does. */
function drawnOnce(frames: Frame[]) {
	const shown = frames.slice(frames.findIndex((f) => f.box))
	const settled = frames.at(-1)!
	for (const f of shown) {
		expect(f, 'the page is drawn once, whole, from its first frame').toMatchObject({ node: settled.node, drawn: settled.drawn, opacity: 1, transition: false })
		expect(f.box?.slice(2), 'its size never changes').toEqual(settled.box?.slice(2))
	}
	return shown
}

for (const openIn of Object.keys(SURFACE) as OpenIn[]) {
	const surface = SURFACE[openIn]
	test(`a page opened in ${openIn} is drawn once as it opens`, async ({ page }) => {
		await gallery(page, openIn)
		// A page opened before the editor's code is in (it loads with the view) gets its text late.
		await card(page, 'f2').click()
		await expect(page.getByTestId('page-editor')).toBeVisible()
		await escape(page)
		await expect(page.locator(surface)).toHaveCount(0)
		const opening = await framesUntilSettled(page, surface, () => card(page).click())
		const shown = drawnOnce(opening.filter((f) => f.after))
		const settled = opening.at(-1)!
		if (openIn === 'side') {
			expect(new Set(shown.map((f) => f.box?.[0])).size, 'the side peek slides in').toBeGreaterThan(1)
			return
		}
		expect(opening.find((f) => f.after)?.box, 'it opens on the first frame, in its final box').toEqual(settled.box)
		const closing = await framesUntilSettled(page, surface, () => escape(page))
		expect(closing.find((f) => f.after)?.box, 'it closes on the first frame').toBeNull()
	})
}

/** Ways to close a page that should all put focus back in the view it was opened from. */
const closings: [string, OpenIn, (page: Page) => Promise<unknown>][] = [
	['side peek, Escape', 'side', escape],
	['full page, Escape', 'page', escape],
	['center peek, Escape', 'center', escape],
	[
		'center peek, a click outside',
		'center',
		async (page) => {
			const peek = (await page.locator(SURFACE.center).boundingBox())!
			await page.mouse.click(peek.x / 2, peek.y + peek.height / 2)
		},
	],
	[
		'center peek, after a trip to full page and back',
		'center',
		async (page) => {
			await page.getByTestId('page-mode').click()
			await expect(page.locator(SURFACE.page)).toBeVisible()
			await page.getByTestId('page-mode').click()
			await expect(page.locator(SURFACE.center)).toBeVisible()
			await escape(page)
		},
	],
]

for (const [how, openIn, close] of closings) {
	test(`closing a page puts focus back in the view: ${how}`, async ({ page }) => {
		await gallery(page, openIn)
		await card(page).click()
		await expect(page.locator(SURFACE[openIn])).toBeVisible()
		await close(page)
		await expect(page.locator(SURFACE[openIn])).toHaveCount(0)
		await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.dv-view'))).toBe(true)
	})
}

/** One frame of the gallery beside its side peek: the cards' widths, the gallery's width, and whether the opened card shows. */
type CardsFrame = { widths: string; room: number; shows: boolean }

function cardsFrame(row: string): CardsFrame {
	const gallery = document.querySelector('[data-testid="gallery"]')!.getBoundingClientRect()
	const cards = [...document.querySelectorAll('[data-testid="card"]')].map((el) => el.getBoundingClientRect())
	const opened = document.querySelector(`[data-testid="card"][data-row-id="${row}"]`)?.getBoundingClientRect()
	return {
		widths: [...new Set(cards.map((r) => Math.round(r.width)))].join(' '),
		room: Math.round(gallery.width),
		shows: !!opened && opened.bottom > gallery.top && opened.top < gallery.bottom && opened.right > gallery.left && opened.left < gallery.right,
	}
}

/** Frames in a row that look the same, with the pane shut or fully open, before the sampling stops. */
const SETTLED_FRAMES = 20

/** How fast the side peek's ease plays while the frames are sampled. */
const EASE_RATE = 0.2

/** How many times the cards' widths change from one frame to the next. */
const reflows = (frames: CardsFrame[]) => frames.filter((f, i) => i > 0 && f.widths !== frames[i - 1].widths).length

const peekCases: [string, { masonry: boolean; reduced: boolean }][] = [
	['', { masonry: false, reduced: false }],
	[', in masonry', { masonry: true, reduced: false }],
	[', with reduced motion', { masonry: false, reduced: true }],
]

for (const [name, { masonry, reduced }] of peekCases) {
	test(`a gallery lays its cards out once as the side peek opens and once as it closes${name}`, async ({ page }) => {
		if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' })
		await gallery(page, 'side', masonry)
		// The editor's code comes in with the first page opened; open and close one first, so the one measured doesn't wait for it.
		await card(page, 'f2').click()
		await expect(page.getByTestId('page-editor')).toBeVisible()
		await escape(page)
		await expect(page.locator(SURFACE.side)).toHaveCount(0)
		// The ease at a fifth of its speed, so a slow runner still draws frames in the middle of it.
		if (!reduced) {
			const cdp = await page.context().newCDPSession(page)
			await cdp.send('Animation.enable')
			await cdp.send('Animation.setPlaybackRate', { playbackRate: EASE_RATE })
		}
		// A card further down, which a reflow anchored on the top row would move.
		const row = 'f9'
		await expect(() => card(page, row).scrollIntoViewIfNeeded()).toPass()
		for (const [act, phase] of [
			[() => card(page, row).click(), 'opens'],
			[() => escape(page), 'closes'],
		] as const) {
			// Every frame from just before the act: the card opens on the pointer's release, which can
			// lay the cards out before the click event that marks a sample `after`.
			const sampler = await sampleFrames(page, cardsFrame, row)
			await expect.poll(async () => (await sampler.read()).length, 'a frame before the act').toBeGreaterThan(0)
			const start = (await sampler.read()).length
			await act()
			const settled = (samples: { value: CardsFrame }[]) => {
				const tail = samples.slice(start).slice(-SETTLED_FRAMES).map((f) => JSON.stringify(f.value))
				return tail.length === SETTLED_FRAMES && tail.every((f) => f === tail[0]) && JSON.stringify(samples[start - 1].value) !== tail[0]
			}
			await expect.poll(async () => settled(await sampler.read()), { message: `the side peek ${phase} and the cards settle`, timeout: 10_000 }).toBe(true)
			const frames = (await sampler.stop()).map((f) => f.value)
			const rooms = new Set(frames.map((f) => f.room))
			if (reduced) expect(rooms.size, `the side peek ${phase} at once`).toBe(2)
			else expect(rooms.size, `the side peek slides as it ${phase}`).toBeGreaterThan(2)
			expect(reflows(frames), `the cards change width once as the side peek ${phase}: ${frames.map((f) => f.widths).join(' | ')}`).toBeLessThanOrEqual(1)
			expect(frames.at(-1)!.widths, `the cards change width as the side peek ${phase}`).not.toBe(frames[0].widths)
			expect(frames.filter((f) => !f.shows).length, `the opened card stays in view as the side peek ${phase}`).toBe(0)
		}
		// With no pane easing, the cards follow the window's width as it changes.
		const before = await page.evaluate(cardsFrame, row)
		await page.setViewportSize({ width: 1000, height: 800 })
		expect((await page.evaluate(cardsFrame, row)).widths, 'the cards follow a window resize').not.toBe(before.widths)
	})
}
