import { expect, test, type Page } from '@playwright/test'
import { expectPageCentered, overlayScrollbars, pageEdges } from './views-helpers'

// PageShell's Focus mode, through FocusExitButton's catalog example. The bar slides
// away and back without moving the text, a fade sits at the top, the bar stays while its menu is
// open, and the Exit Focus Mode button leaves.

const open = async (page: Page) => {
	await page.goto('/#/solo/part:focusexitbutton')
	const shell = page.getByTestId('focus-demo-page')
	await expect(shell.locator('.ProseMirror')).toContainText('Call me Ishmael')
	return shell
}

/**
 * Flips Focus mode and samples a line's top every frame for `ms`: the line is the paragraph nearest
 * the middle of the scroll. Returns each frame's top and the bar's top.
 */
const sampleToggle = (page: Page, ms = 700) =>
	page.evaluate(async (ms) => {
		const shell = document.querySelector('[data-testid="focus-demo-page"]') as HTMLElement
		const scroll = shell.querySelector('.dv-scroll') as HTMLElement
		const bar = shell.querySelector('.dv-bar') as HTMLElement
		const box = scroll.getBoundingClientRect()
		const mid = box.top + box.height / 2
		const line = [...shell.querySelectorAll('.ProseMirror > p')].find((p) => p.getBoundingClientRect().bottom > mid) as HTMLElement
		const tops: number[] = [line.getBoundingClientRect().top]
		const bars: number[] = [bar.getBoundingClientRect().top]
		;(document.querySelector('[data-testid="focus-demo-switch"]') as HTMLElement).click()
		const start = performance.now()
		await new Promise<void>((done) => {
			const frame = () => {
				tops.push(line.getBoundingClientRect().top)
				bars.push(bar.getBoundingClientRect().top)
				if (performance.now() - start < ms) requestAnimationFrame(frame)
				else done()
			}
			requestAnimationFrame(frame)
		})
		return { tops, bars, slide: getComputedStyle(shell).getPropertyValue('--dv-focus-slide') }
	}, ms)

test('entering and leaving Focus mode slides the bar and never moves the text', async ({ page }) => {
	const shell = await open(page)
	await shell.locator('.dv-scroll').evaluate((el) => (el.scrollTop = 120))
	await page.mouse.move(5, 790)

	const enter = await sampleToggle(page)
	const before = enter.tops[0]
	for (const top of enter.tops) expect(Math.abs(top - before)).toBeLessThan(1)
	// The bar slid (it was somewhere between in place and gone on some frame) and ended out of sight.
	const barStart = enter.bars[0]
	const barEnd = enter.bars.at(-1)!
	expect(barEnd).toBeLessThan(barStart - 30)
	expect(enter.bars.some((b) => b < barStart - 1 && b > barEnd + 1)).toBe(true)
	expect(parseFloat(enter.slide)).toBeGreaterThanOrEqual(250)
	expect(parseFloat(enter.slide)).toBeLessThanOrEqual(400)
	await expect(shell).toHaveAttribute('data-focus-hidden', '')
	// The fade lies over the top of the text.
	await expect(shell.locator('.dv-focus-fade')).toBeVisible()

	const leave = await sampleToggle(page)
	for (const top of leave.tops) expect(Math.abs(top - before)).toBeLessThan(1)
	expect(leave.bars.at(-1)).toBeCloseTo(barStart, 0)
	await expect(shell).not.toHaveAttribute('data-focus-lifted', '')
	await expect(shell.locator('.dv-focus-fade')).toBeHidden()
})

test('the text stays put at the very top of the page too', async ({ page }) => {
	const shell = await open(page)
	const title = shell.getByTestId('page-title')
	const y = (await title.boundingBox())!.y
	await page.getByTestId('focus-demo-switch').click()
	await expect(shell).toHaveAttribute('data-focus-hidden', '')
	expect((await title.boundingBox())!.y).toBeCloseTo(y, 0)
	await page.getByTestId('focus-demo-switch').click()
	await expect(shell).not.toHaveAttribute('data-focus-lifted', '')
	expect((await title.boundingBox())!.y).toBeCloseTo(y, 0)
})

test('the bar comes back at the top edge, stays while its menu is open, and Exit Focus Mode leaves', async ({ page }) => {
	const shell = await open(page)
	await page.getByTestId('focus-demo-switch').click()
	await expect(shell).toHaveAttribute('data-focus-hidden', '')
	const box = (await shell.boundingBox())!
	// Once it has slid away (a pointer over the bar while it slides keeps it, as a hovered bar does).
	await page.waitForTimeout(450)
	// Near the top edge: back.
	await page.mouse.move(box.x + 200, box.y + 40)
	await expect(shell).toHaveAttribute('data-focus-hidden', '')
	await page.mouse.move(box.x + 200, box.y + 10)
	await expect(shell).not.toHaveAttribute('data-focus-hidden', '')
	// The menu opens from ⋯; the pointer goes far down into it and the bar stays.
	await shell.getByTestId('focus-demo-menu').click()
	const trash = page.getByRole('menuitem', { name: 'Move to trash' })
	await expect(trash).toBeVisible()
	const item = (await trash.boundingBox())!
	expect(item.y - box.y).toBeGreaterThan(112)
	await page.mouse.move(item.x + 10, item.y + item.height / 2)
	await page.waitForTimeout(400)
	await expect(shell).not.toHaveAttribute('data-focus-hidden', '')
	await page.keyboard.press('Escape')
	// Away from the bar, the focus put back in the text: it slides away.
	await shell.locator('.ProseMirror p').nth(3).click()
	await expect(shell).toHaveAttribute('data-focus-hidden', '')
	// Exit Focus Mode, left of ⋯.
	await page.mouse.move(box.x + 200, box.y + 5)
	const exit = shell.getByRole('button', { name: 'Exit Focus Mode' })
	await expect(exit).toBeVisible()
	await exit.click()
	await expect(page.getByTestId('focus-demo-switch')).toHaveAttribute('aria-checked', 'false')
	await expect(exit).toHaveCount(0)
	await expect(shell).not.toHaveAttribute('data-focus-lifted', '')
})

test('under reduced motion the bar goes at once', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' })
	const shell = await open(page)
	await page.mouse.move(5, 790)
	const enter = await sampleToggle(page, 200)
	expect(enter.slide.trim()).toBe('0ms')
	for (const top of enter.tops) expect(Math.abs(top - enter.tops[0])).toBeLessThan(1)
	await expect(shell).toHaveAttribute('data-focus-hidden', '')
})

// A cover runs from the pane's start edge to the scrollbar while the column sits centered in the
// pane, with a classic (space-taking) scrollbar and an overlay one; in Paper mode the cover is on
// the sheet, and the sheet is centered. Whether the page scrolls or not, and in Focus mode.
test('the cover reaches the pane’s start edge and the page sits centered, with either kind of scrollbar', async ({ page }) => {
	const shell = await open(page)
	const scroll = shell.locator('.dv-scroll')
	await expect(shell.getByTestId('page-hero')).toBeVisible()
	const paper = page.getByRole('switch', { name: 'Paper mode' })
	const focus = page.getByRole('switch', { name: 'Focus mode' })
	for (const overlay of [false, true]) {
		const bars = overlay ? await overlayScrollbars(page) : null
		for (const tall of [false, true]) {
			// A pane tall enough that the page doesn't scroll, then the usual one that does.
			await page.getByTestId('focus-demo').evaluate((el, tall) => (el.style.height = tall ? '4000px' : ''), tall)
			for (const [on, inFocus] of [[false, false], [true, false], [false, true]] as const) {
				if ((await paper.getAttribute('aria-checked')) !== String(on)) await paper.click()
				if ((await focus.getAttribute('aria-checked')) !== String(inFocus)) await focus.click()
				await expect(shell.locator('.dv-inner[data-parasol-paper-sheet]')).toHaveCount(on ? 1 : 0)
				if (inFocus) await expect(shell).toHaveAttribute('data-focus-hidden', '')
				else await expect(shell).not.toHaveAttribute('data-focus-lifted')
				const edges = await pageEdges(scroll)
				// On paper the sheet is at least a pane tall under the cover, so that page always scrolls.
				if (!tall || !on) expect(edges.scrolls).toBe(!tall)
				// The kit's scrollbar takes room on a page that scrolls; an overlay one takes none, and a page
				// that fits has none, so its cover runs to the pane's end edge.
				if (overlay || !edges.scrolls) expect(edges.bars).toBe(0)
				else expect(edges.bars).toBeGreaterThan(0)
				expectPageCentered(edges, { bleeds: !on })
			}
		}
		await bars?.off()
	}
})
