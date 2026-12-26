import { expect, test, type Page } from '@playwright/test'

// A ring a clipping box would cut is drawn inside (focus-fit.ts, design rule 24). Only a browser has
// :focus-visible, layout and animations, so what decides when the ring is measured is checked here:
// a click shows no ring and measures nothing, and a key that turns the ring on fits it.
const open = async (page: Page) => {
	await page.goto('/#/solo/part:installfocusfit')
	const flush = page.getByRole('button', { name: 'Flush' })
	await expect(flush).toBeVisible()
	return flush
}
const INSIDE = '-2px'

test('Tab to a control flush with a clipping box draws its ring inside; one with room keeps it outside', async ({ page }) => {
	const flush = await open(page)
	await page.getByRole('textbox', { name: 'A text field' }).click()
	await page.keyboard.press('Tab')
	await expect(flush).toBeFocused()
	await expect(flush).toHaveCSS('outline-style', 'solid')
	await expect(flush).toHaveCSS('outline-offset', INSIDE)
	await page.keyboard.press('Tab')
	const padded = page.getByRole('button', { name: 'Padded' })
	await expect(padded).toHaveCSS('outline-style', 'solid')
	await expect(padded).not.toHaveCSS('outline-offset', INSIDE)
	await expect(padded).not.toHaveAttribute('data-focus-fit')
})

test('a clicked control has no ring, and a key press on it shows the ring fitted from its first frame', async ({ page }) => {
	const flush = await open(page)
	await flush.click()
	await expect(flush).toBeFocused()
	await expect(flush).toHaveCSS('outline-style', 'none')
	// Past the longest the fit keeps measuring after a focus, so only the key can fit it.
	await page.waitForTimeout(1600)
	await expect(flush).not.toHaveAttribute('data-focus-fit')
	// Each frame's ring as it is painted: one that shows is never outside the box.
	await flush.evaluate((el) => {
		const seen: string[] = ((window as unknown as { __rings: string[] }).__rings = [])
		const read = () => {
			const s = getComputedStyle(el)
			if (s.outlineStyle !== 'none') seen.push(s.outlineOffset)
			// A task after the frame's callbacks, once they have all run.
			requestAnimationFrame(() => setTimeout(read))
		}
		read()
	})
	await page.keyboard.press('ArrowDown')
	await expect(flush).toHaveCSS('outline-style', 'solid')
	await expect(flush).toHaveCSS('outline-offset', INSIDE)
	const seen = await page.evaluate(() => (window as unknown as { __rings: string[] }).__rings)
	expect(new Set(seen)).toEqual(new Set([INSIDE]))
})

for (const how of ['the popup that clips it grows', 'a box between it and the popup slides'] as const) {
	test(`keyboard focus in an animating popup is fitted once it lands: ${how}`, async ({ page }) => {
		const flush = await open(page)
		await page.getByRole('textbox', { name: 'A text field' }).click()
		// The button starts clear of its clipping box and ends flush with it.
		await flush.evaluate((el, grows) => {
			const clip = el.parentElement!
			const slider = document.createElement('div')
			clip.append(slider)
			slider.append(el)
			const timing = { duration: 600, easing: 'ease-out' }
			el.addEventListener('focus', () => (grows ? clip.animate([{ height: '0px' }, { height: '0px', offset: 0.5 }, { height: `${clip.offsetHeight}px` }], timing) : slider.animate([{ transform: 'translateY(200px)' }, { transform: 'translateY(100px)', offset: 0.5 }, { transform: 'none' }], timing)), { once: true })
		}, how.includes('grows'))
		await page.keyboard.press('Tab')
		await expect(flush).toBeFocused()
		await expect(flush).toHaveCSS('outline-offset', INSIDE)
	})
}
