import { expect, test, type Page } from '@playwright/test'
import { appPages } from './app-pages'

/**
 * Design rule 90: panes side by side have top bars of one height, so the line under them runs
 * straight across the window. A top bar is anything at the top of a pane with a line under it
 * (or one of the kit's pane heads); every one on the page must end at the same y.
 */
async function bars(page: Page) {
	return page.evaluate(() => {
		// The kit's pane tops, which draw their line with a shadow or a child rather than a border.
		const HEADS = '.parasol-sidebar-head, .parasol-list-header, .parasol-detail-bar, .parasol-page-header, [data-stack-bar], [data-pane-head]'
		const out: { what: string; left: number; bottom: number }[] = []
		const shell = document.querySelector('.parasol-desktop') ?? document.body
		const top = shell.getBoundingClientRect().top
		for (const el of document.querySelectorAll<HTMLElement>('body *')) {
			const r = el.getBoundingClientRect()
			if (Math.abs(r.top - top) > 1 || r.height < 24 || r.height > 100 || r.width < 120) continue
			const cs = getComputedStyle(el)
			const ruled = parseFloat(cs.borderBottomWidth) > 0 && cs.borderBottomStyle !== 'none'
			if (!ruled && !el.matches(HEADS)) continue
			if (cs.visibility === 'hidden' || el.closest('[aria-hidden="true"], [inert]')) continue
			out.push({ what: `${el.tagName.toLowerCase()}.${String(el.className).split(' ').filter((c) => !c.startsWith('s-'))[0] ?? ''}`, left: Math.round(r.left), bottom: Math.round(r.bottom * 2) / 2 })
		}
		return out
	})
}

const PAGES = [
	...(appPages.paneHeads ?? []),
	['a part beside the list', '/#/part/button'],
	['a foundation page', '/#/colour'],
	['the data views', '/#/views'],
] as const

for (const [name, url] of PAGES) {
	test(`pane top bars line up: ${name}`, async ({ page }) => {
		await page.setViewportSize({ width: 1500, height: 900 })
		await page.goto(url)
		await page.locator('.parasol-sidebar-head').first().waitFor()
		// Every pane has drawn its bar (a busy machine draws the open page a moment after the list).
		await expect.poll(async () => (await bars(page)).length, { timeout: 10_000 }).toBeGreaterThan(1)
		await page.waitForLoadState('networkidle')
		const found = await bars(page)
		const bottoms = new Set(found.map((b) => b.bottom))
		expect(bottoms.size, JSON.stringify(found)).toBe(1)
	})
}

/**
 * Design rule 37: every pane's top bar starts its first glyph and ends its last one on the gutters the
 * rows and text under it sit on, the end's wider by what a scrollbar needs. The buttons' own padding hangs
 * out past that (barEdges). The sidebar has edges of its own.
 */
async function barEnds(page: Page) {
	return page.evaluate(() => {
		const out: { what: string; start: number; end: number; gutter: number; gutterEnd: number }[] = []
		for (const bar of document.querySelectorAll<HTMLElement>('.parasol-list-header, .parasol-detail-bar, .parasol-page-header, .dv-toolbar, .dv-bar')) {
			if (bar.closest('[inert], [aria-hidden="true"]') || bar.offsetWidth < 120 || bar.getBoundingClientRect().top > 80) continue
			let left = Infinity
			let right = -Infinity
			const add = (r: DOMRect) => {
				if (r.width <= 1) return
				left = Math.min(left, r.left)
				right = Math.max(right, r.right)
			}
			const shows = (el: Element) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
			// A filled or outline button is seen whole; a ghost one only by its icon and words.
			for (const el of bar.querySelectorAll('svg, img, [data-slot="button"][data-variant="default"], [data-slot="button"][data-variant="outline"]')) if (shows(el)) add(el.getBoundingClientRect())
			const texts = document.createTreeWalker(bar, NodeFilter.SHOW_TEXT)
			for (let n = texts.nextNode(); n; n = texts.nextNode()) {
				if (!n.textContent?.trim() || !n.parentElement || !shows(n.parentElement)) continue
				const range = document.createRange()
				range.selectNodeContents(n)
				for (const r of range.getClientRects()) add(r)
			}
			const box = bar.getBoundingClientRect()
			const probe = bar.appendChild(document.createElement('i'))
			probe.style.cssText = 'position:absolute;width:var(--parasol-gutter)'
			const gutter = probe.getBoundingClientRect().width
			probe.style.width = 'var(--parasol-gutter-end)'
			const gutterEnd = probe.getBoundingClientRect().width
			probe.remove()
			out.push({ what: bar.className.split(' ')[0], start: left - box.left, end: box.right - right, gutter, gutterEnd })
		}
		return out
	})
}

for (const [name, url, open] of [
	['a list beside a part', '/#/part/button', false],
	['a view beside its open item', '/#/views', true],
] as const) {
	test(`pane top bars share their side edges: ${name}`, async ({ page }) => {
		await page.setViewportSize({ width: 1500, height: 900 })
		await page.goto(url)
		if (open) {
			await page.getByRole('button', { name: /^Open/ }).first().dispatchEvent('click')
			await page.getByTestId('page-bar').waitFor()
		}
		await expect(async () => {
			const found = await barEnds(page)
			expect(found.length).toBeGreaterThan(1)
			for (const b of found) {
				expect(Math.abs(b.start - b.gutter), JSON.stringify(b)).toBeLessThan(1)
				// A bar with nothing at its end (a title alone) has no end edge to share.
				if (b.end < 60) expect(Math.abs(b.end - b.gutterEnd), JSON.stringify(b)).toBeLessThan(1)
			}
		}).toPass({ timeout: 10_000 })
	})
}

// Rule 90's bottom bars: panes' footers and status bars side by side share one top line.
test('pane bottom bars line up: PaneFoot beside PaneFoot', async ({ page }) => {
	await page.goto('/#/solo/part:panefoot')
	const feet = page.locator('[data-pane-foot]')
	await expect(feet).toHaveCount(2)
	const boxes = await feet.evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { top: r.top, height: r.height } }))
	expect(boxes[0].top).toBe(boxes[1].top)
	expect(boxes[0].height).toBe(boxes[1].height)
	// The one pane foot height, whatever the bar holds.
	const want = await page.evaluate(() => {
		const probe = document.createElement('div')
		probe.style.height = 'var(--parasol-pane-foot-h)'
		document.querySelector('[data-pane-foot]')!.parentElement!.append(probe)
		const h = probe.getBoundingClientRect().height
		probe.remove()
		return h
	})
	expect(boxes[0].height).toBe(want)
})

// Rule 37: a list's end inset is wider than its start only while its scrollbar takes the room, and the search field over it keeps to the rows.
test('a list’s sides are even until it scrolls, and the search field’s end moves with the rows’', async ({ page }) => {
	await page.goto('/#/solo/part:listpane')
	const list = page.getByRole('listbox', { name: 'Messages' })
	await expect(list.getByRole('option').first()).toBeVisible()
	const sides = () =>
		list.evaluate((el) => {
			const pane = el.getBoundingClientRect()
			const row = el.querySelector('[role="option"]')!.getBoundingClientRect()
			const field = el.parentElement!.querySelector('.parasol-search')!.getBoundingClientRect()
			return { start: Math.round(row.left - pane.left), end: Math.round(pane.right - row.right), fieldOff: Math.round(field.right - row.right), scrolls: el.scrollHeight > el.clientHeight }
		})
	await expect.poll(sides).toEqual({ start: 8, end: 16, fieldOff: 0, scrolls: true })
	await page.getByPlaceholder('Search by sender or subject').fill('ada quarterly work')
	await expect.poll(async () => (await sides()).scrolls).toBe(false)
	await expect.poll(sides).toEqual({ start: 8, end: 8, fieldOff: 0, scrolls: false })
	await page.getByPlaceholder('Search by sender or subject').fill('')
	await expect.poll(sides).toEqual({ start: 8, end: 16, fieldOff: 0, scrolls: true })
})
