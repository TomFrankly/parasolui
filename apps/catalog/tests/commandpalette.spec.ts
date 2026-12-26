import AxeBuilder from '@axe-core/playwright'
import { markKnown } from './known'
import { expect, test, type Locator, type Page } from '@playwright/test'

// part:commandpalette — rule 20 (edge fades, a keyboard-picked row never flush on the edge) and
// the launcher's list keys.

const PLACEHOLDER = 'Search commands, parts, rules and tokens'

async function openPalette(page: Page, query = '') {
	await page.goto('/#/all')
	await expect(page.getByRole('option').first()).toBeVisible()
	await page.keyboard.press('ControlOrMeta+k')
	const field = page.getByPlaceholder(PLACEHOLDER)
	await expect(field).toBeFocused()
	if (query) await field.pressSequentially(query)
	// Enough rows to scroll.
	await expect.poll(() => state(page).then((s) => s.max)).toBeGreaterThan(100)
	return field
}

/** The highlighted row and where it sits in the list, layout px. */
function state(page: Page) {
	return page.evaluate(() => {
		const list = document.getElementById('parasol-palette-list')!
		const rows = [...list.querySelectorAll<HTMLElement>('[role="option"]')]
		const row = list.querySelector<HTMLElement>('[aria-selected="true"]')
		const box = list.getBoundingClientRect()
		const r = row?.getBoundingClientRect()
		return {
			active: row ? Number(row.dataset.index) : -1,
			count: rows.length,
			scrollTop: list.scrollTop,
			max: list.scrollHeight - list.clientHeight,
			rowHeight: rows[0]?.offsetHeight ?? 0,
			perPage: Math.max(1, Math.floor(list.clientHeight / (rows[0]?.offsetHeight || 32)) - 1),
			above: r ? r.top - box.top : 0,
			below: r ? box.top + list.clientHeight - r.bottom : 0,
			fadeTop: list.hasAttribute('data-fade-top'),
			fadeBottom: list.hasAttribute('data-fade-bottom'),
		}
	})
}

/** Once revealRow has run: the row is clear of both edges, or the list is at the matching end. */
/** Where a field's text starts, from the palette's left edge (a page with a preview can make the palette wider). */
const textStart = (field: Locator) =>
	field.evaluate((el) => el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft) - el.closest('.parasol-palette-field')!.getBoundingClientRect().left)
/** Where the icon before the field (the magnifier, or a page's back arrow) starts, from the palette's left edge. */
const iconStart = (page: Page) =>
	page
		.locator('.parasol-palette-glass, .parasol-palette-back svg')
		.first()
		.evaluate((el) => el.getBoundingClientRect().left - el.closest('.parasol-palette-field')!.getBoundingClientRect().left)

async function expectClear(page: Page) {
	await expect
		.poll(async () => {
			const s = await state(page)
			if (s.active === 0) return s.scrollTop === 0 ? 'ok' : `first row, scrollTop ${s.scrollTop}`
			if (s.active === s.count - 1) return Math.abs(s.scrollTop - s.max) <= 1 ? 'ok' : `last row, scrollTop ${s.scrollTop} of ${s.max}`
			// Never flush: at least half a row (the neighbour's peek, or the fade) on each side.
			const gap = s.rowHeight / 2
			return s.above >= gap && s.below >= gap ? 'ok' : `row ${s.active}: ${s.above.toFixed(1)} above, ${s.below.toFixed(1)} below`
		})
		.toBe('ok')
}

test.describe('CommandPalette', () => {
	test('the list fades its clipped ends', async ({ page }) => {
		await openPalette(page, 'e')
		let s = await state(page)
		expect(s.fadeTop).toBe(false)
		expect(s.fadeBottom).toBe(true)
		await page.keyboard.press('End')
		await page.keyboard.press('ControlOrMeta+ArrowDown')
		await expect.poll(() => state(page).then((x) => x.fadeTop && !x.fadeBottom)).toBe(true)
		s = await state(page)
		expect(s.active).toBe(s.count - 1)
	})

	test('↓ and ↑ keep the highlighted row off the edge, and wrap', async ({ page }) => {
		await openPalette(page, 'e')
		const { count, perPage } = await state(page)
		for (let i = 1; i < perPage + 4; i++) {
			await page.keyboard.press('ArrowDown')
			await expect.poll(() => state(page).then((s) => s.active)).toBe(i)
			await expectClear(page)
		}
		for (let i = 0; i < 3; i++) {
			await page.keyboard.press('ArrowUp')
			await expectClear(page)
		}
		await page.keyboard.press('ControlOrMeta+ArrowUp')
		await page.keyboard.press('ArrowUp')
		await expect.poll(() => state(page).then((s) => s.active)).toBe(count - 1)
		await expectClear(page)
	})

	test('↓ and ↑ through the whole list keep the row one distance from the edge, headings or not', async ({ page }) => {
		await openPalette(page)
		const { count } = await state(page)
		expect(await page.locator('#parasol-palette-list .parasol-palette-group').count()).toBeGreaterThan(2)
		/** Each press that scrolled the list short of its end: how far the row ends up from the edge it moved toward. */
		const walk = async (key: 'ArrowDown' | 'ArrowUp') => {
			const gaps: { row: number; gap: number }[] = []
			let last = await state(page)
			for (let i = 1; i < count; i++) {
				await page.keyboard.press(key)
				const want = key === 'ArrowDown' ? i : count - 1 - i
				await expect.poll(() => state(page).then((s) => s.active)).toBe(want)
				await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
				const now = await state(page)
				const scrolled = Math.abs(now.scrollTop - last.scrollTop) > 0.5
				const short = key === 'ArrowDown' ? now.scrollTop < now.max - 1 : now.scrollTop > 1
				if (scrolled && short) gaps.push({ row: want, gap: key === 'ArrowDown' ? now.below : now.above })
				last = now
			}
			return gaps
		}
		for (const key of ['ArrowDown', 'ArrowUp'] as const) {
			const gaps = await walk(key)
			expect(gaps.length, key).toBeGreaterThan(3)
			const spread = Math.max(...gaps.map((g) => g.gap)) - Math.min(...gaps.map((g) => g.gap))
			expect(spread, `${key}: ${gaps.map((g) => `row ${g.row} ${g.gap.toFixed(1)}px`).join(', ')}`).toBeLessThanOrEqual(1)
		}
	})

	test('PageDown / PageUp move by the rows that fit less one, stop at the ends, never flush', async ({ page }) => {
		await openPalette(page, 'e')
		const { count, perPage } = await state(page)
		expect(perPage).toBeGreaterThan(1)
		let at = 0
		while (at < count - 1) {
			await page.keyboard.press('PageDown')
			at = Math.min(count - 1, at + perPage)
			await expect.poll(() => state(page).then((s) => s.active)).toBe(at)
			await expectClear(page)
		}
		await page.keyboard.press('PageDown')
		await expect.poll(() => state(page).then((s) => s.active)).toBe(count - 1)
		while (at > 0) {
			await page.keyboard.press('PageUp')
			at = Math.max(0, at - perPage)
			await expect.poll(() => state(page).then((s) => s.active)).toBe(at)
			await expectClear(page)
		}
		await page.keyboard.press('PageUp')
		await expect.poll(() => state(page).then((s) => s.active)).toBe(0)
	})

	test('⌘↓ / ⌘↑ go to the last and first row', async ({ page }) => {
		await openPalette(page, 'e')
		const { count } = await state(page)
		await page.keyboard.press('ControlOrMeta+ArrowDown')
		await expect.poll(() => state(page).then((s) => s.active)).toBe(count - 1)
		await expectClear(page)
		await page.keyboard.press('ControlOrMeta+ArrowUp')
		await expect.poll(() => state(page).then((s) => s.active)).toBe(0)
		await expectClear(page)
	})

	test('Home / End are the list’s while the field is empty, the field’s once it has text', async ({ page }) => {
		const field = await openPalette(page)
		const { count } = await state(page)
		await page.keyboard.press('End')
		await expect.poll(() => state(page).then((s) => s.active)).toBe(count - 1)
		await expectClear(page)
		await page.keyboard.press('Home')
		await expect.poll(() => state(page).then((s) => s.active)).toBe(0)
		await expectClear(page)

		await field.pressSequentially('e')
		await page.keyboard.press('ArrowDown')
		await page.keyboard.press('ArrowDown')
		// Left to the field: the highlight stays and the browser's own handling isn't stopped (where
		// the caret goes is the platform's: a Mac's Home doesn't move it in a field).
		await field.evaluate((el) => {
			const w = window as unknown as { kept: string[] }
			w.kept = []
			el.addEventListener('keydown', (e) => setTimeout(() => !e.defaultPrevented && w.kept.push(e.key)))
		})
		await page.keyboard.press('Home')
		expect((await state(page)).active).toBe(2)
		await page.keyboard.press('End')
		expect((await state(page)).active).toBe(2)
		await expect.poll(() => page.evaluate(() => (window as unknown as { kept: string[] }).kept)).toEqual(['Home', 'End'])

		// With Ctrl they are the list's even then.
		const { count: found } = await state(page)
		await page.keyboard.press('Control+End')
		await expect.poll(() => state(page).then((s) => s.active)).toBe(found - 1)
		await page.keyboard.press('Control+Home')
		await expect.poll(() => state(page).then((s) => s.active)).toBe(0)
	})

	test('keys are ignored while an IME is composing', async ({ page }) => {
		const field = await openPalette(page, 'e')
		await field.evaluate((el) => {
			for (const key of ['ArrowDown', 'PageDown', 'End', 'Enter'])
				el.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing: true, bubbles: true, cancelable: true }))
		})
		await page.evaluate(() => new Promise(requestAnimationFrame))
		const s = await state(page)
		expect(s.active).toBe(0)
		expect(s.scrollTop).toBe(0)
		await expect(field).toBeVisible()
	})

	test('typing puts the highlight and the scroll back at the top', async ({ page }) => {
		const field = await openPalette(page, 'e')
		await page.keyboard.press('PageDown')
		await page.keyboard.press('PageDown')
		await expect.poll(() => state(page).then((s) => s.scrollTop)).toBeGreaterThan(0)
		await field.pressSequentially('n')
		await expect.poll(() => state(page).then((s) => [s.active, s.scrollTop])).toEqual([0, 0])
	})

	test('hover highlights a row but never scrolls', async ({ page }) => {
		await openPalette(page, 'e')
		await page.keyboard.press('PageDown')
		await expectClear(page)
		const before = (await state(page)).scrollTop
		const box = (await page.locator('#parasol-palette-list').boundingBox())!
		// The row half under the bottom fade.
		await page.mouse.move(box.x + box.width / 2, box.y + box.height - 40)
		await page.mouse.move(box.x + box.width / 2, box.y + box.height - 6, { steps: 6 })
		await page.waitForTimeout(100)
		const s = await state(page)
		expect(s.scrollTop).toBe(before)
	})
})

// The demo palette in part:commandpalette's example (palette-demo.svelte.ts): search, pages,
// previews, tiles, Recent, the selection's actions and no-match rows.
test.describe('CommandPalette: search, pages, tiles and what leads', () => {
	const DEMO = 'Search the demo commands'

	async function openDemo(page: Page) {
		await page.getByRole('button', { name: 'Open the demo palette' }).click()
		// By its name: on a phone's width the placeholder is only "Search".
		const field = page.getByRole('combobox', { name: DEMO })
		await expect(field).toBeFocused()
		return field
	}
	const list = (page: Page) => page.locator('#parasol-palette-list')
	/** The rows' names, in order. */
	const names = (page: Page) => list(page).locator('[role="option"] .parasol-palette-label').allTextContents()
	const groups = (page: Page) => list(page).locator('.parasol-palette-group').allTextContents()
	const activeRow = (page: Page) => list(page).locator('[aria-selected="true"]')

	test.beforeEach(async ({ page }) => {
		await page.goto('/#/solo/part:commandpalette')
		await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', 'part:commandpalette')
	})

	test('a search is one flat list, best first, each row saying where it lives', async ({ page }) => {
		const field = await openDemo(page)
		await expect(list(page)).toHaveAttribute('data-view', 'grouped')
		await field.pressSequentially('the')
		await expect(list(page)).toHaveAttribute('data-view', 'flat')
		await expect.poll(() => groups(page)).toEqual([])
		// A word that starts with it, then anywhere; ties keep their order.
		await expect.poll(() => names(page)).toEqual(['Shuffle the cells'])
		await field.fill('stripes')
		// What's on a page is found from the commands, under the page's name.
		await expect.poll(() => names(page)).toEqual(['Stripes'])
		await expect(activeRow(page).locator('[data-part="where"]')).toHaveText('Pick a pattern')
		await page.keyboard.press('Enter')
		await expect(page.getByText('Ran: Pattern Stripes')).toBeVisible()
	})

	test('an alias finds a row and shows the word that found it', async ({ page }) => {
		const field = await openDemo(page)
		await field.pressSequentially('random')
		await expect.poll(() => names(page)).toEqual(['Shuffle the cells'])
		await expect(activeRow(page).locator('[data-part="via"]')).toHaveText('random')
		// From the app's alias table, beside the action's own.
		await field.fill('download')
		await expect.poll(() => names(page)).toEqual(['Export'])
		await expect(activeRow(page).locator('[data-part="via"]')).toHaveText('download')
		await field.fill('export')
		await expect(activeRow(page).locator('[data-part="via"]')).toHaveCount(0)
	})

	test('a long hint is cut before the name, and shows whole in a tooltip', async ({ page }) => {
		// A narrow window: the row has room for the name and only part of the hints.
		await page.setViewportSize({ width: 375, height: 812 })
		const field = await openDemo(page)
		await field.pressSequentially('onboarding')
		await expect.poll(() => names(page)).toContain('Onboarding interviews')
		const row = list(page).locator('[data-id="doc:interviews"]')
		const sizes = await row.evaluate((el) => {
			const label = el.querySelector<HTMLElement>('.parasol-palette-label')!
			const hint = el.querySelector<HTMLElement>('[data-part="hint"]')!
			return { nameCut: label.scrollWidth > label.clientWidth, hintCut: hint.scrollWidth > hint.clientWidth, hint: hint.offsetWidth, row: el.clientWidth }
		})
		expect(sizes.nameCut).toBe(false)
		expect(sizes.hintCut).toBe(true)
		expect(sizes.hint).toBeLessThanOrEqual(sizes.row / 2)
		await row.locator('[data-part="hint"]').hover()
		await expect(page.getByRole('tooltip')).toContainText('Research / Onboarding study / Round two / Interviews / Transcripts')
	})

	test('a search that finds nothing offers the no-match rows', async ({ page }) => {
		const field = await openDemo(page)
		await field.pressSequentially('zebra')
		await expect.poll(() => groups(page)).toEqual(['Nothing matches “zebra”'])
		await expect.poll(() => names(page)).toEqual(['New document named “zebra”', 'Ask for it in feedback'])
		await page.keyboard.press('Enter')
		await expect(page.getByText('Ran: New document named zebra')).toBeVisible()
		// A no-match row isn't remembered.
		await openDemo(page)
		await expect.poll(() => groups(page)).not.toContain('Recent')
	})

	test('a page opens in place, searches its own items, previews the highlighted one, and Esc steps back', async ({ page }) => {
		const field = await openDemo(page)
		await expect(list(page).locator('[data-id="style.colour"] [data-part="opens"]')).toHaveCount(1)
		const foot = page.locator('.parasol-palette-foot')
		await expect(foot).toContainText('Run')
		await field.pressSequentially('color')
		await expect(foot).toContainText('Open')
		const rootText = await textStart(field)
		const rootIcon = await iconStart(page)
		await page.keyboard.press('Enter')
		await expect(page.getByPlaceholder('Open a color')).toBeFocused()
		await expect(page.getByRole('button', { name: 'Back to commands' })).toBeVisible()
		// On a page the back arrow takes the magnifier's place: the text starts where it did on the commands.
		expect(Math.abs((await textStart(page.getByPlaceholder('Open a color'))) - rootText)).toBeLessThanOrEqual(0.5)
		expect(Math.abs((await iconStart(page)) - rootIcon)).toBeLessThanOrEqual(0.5)
		await expect(foot).toContainText('Choose')
		await expect(foot).toContainText('Back')
		await expect.poll(() => names(page).then((n) => n.slice(0, 3))).toEqual(['Red', 'Orange', 'Amber'])
		const pane = page.getByRole('complementary', { name: 'Preview' })
		await expect(pane.getByRole('heading')).toHaveText('Red')
		await expect(pane.locator('img')).toHaveAttribute('src', /^data:image\/png/)
		await expect(pane).toContainText('Hue')
		// The picture stays while the next is drawn, then changes.
		const red = await pane.locator('img').getAttribute('src')
		await page.keyboard.press('ArrowDown')
		await expect(pane.getByRole('heading')).toHaveText('Orange')
		await expect(pane.locator('img')).toHaveCount(1)
		await expect.poll(() => pane.locator('img').getAttribute('src')).not.toBe(red)
		// The page's search; Esc clears it, then steps back, then closes.
		await page.getByPlaceholder('Open a color').pressSequentially('crim')
		await expect.poll(() => names(page)).toEqual(['Red'])
		await page.keyboard.press('Escape')
		await expect(page.getByPlaceholder('Open a color')).toHaveValue('')
		await page.keyboard.press('Escape')
		await expect(page.getByPlaceholder(DEMO)).toBeFocused()
		await page.keyboard.press('Escape')
		await expect(page.getByPlaceholder(DEMO)).toHaveCount(0)
	})

	test('a search page answers what is typed in the same bar, and opens straight from a key or button', async ({ page }) => {
		await page.getByRole('button', { name: 'Search documents' }).click()
		const field = page.getByPlaceholder('Search documents')
		await expect(field).toBeFocused()
		await expect.poll(() => names(page)).toEqual(['Quarterly plan', 'Meeting notes', 'Budget'])
		await field.pressSequentially('onboarding study')
		await expect.poll(() => names(page)).toEqual(['Budget', 'Launch checklist'])
		await expect(page.getByRole('complementary', { name: 'Preview' }).getByRole('heading')).toHaveText('Budget')
		await field.pressSequentially(' zebra')
		await expect(list(page)).toContainText('Nothing matches')
		await page.keyboard.press('Escape')
		await page.keyboard.press('Escape')
		await expect(page.getByPlaceholder(DEMO)).toBeFocused()
	})

	test('the preview pane hides when the palette is narrow', async ({ page }) => {
		await page.setViewportSize({ width: 600, height: 800 })
		const field = await openDemo(page)
		await field.pressSequentially('color')
		await page.keyboard.press('Enter')
		await expect(page.getByPlaceholder('Open a color')).toBeFocused()
		await expect(page.getByRole('complementary', { name: 'Preview' })).toBeHidden()
	})

	test('a page of tiles is a grid of pictures the arrows move across and between rows', async ({ page }) => {
		const field = await openDemo(page)
		await field.pressSequentially('pattern')
		await page.keyboard.press('Enter')
		await expect(page.getByPlaceholder('Pick a pattern')).toBeFocused()
		await expect(list(page)).toHaveAttribute('data-view', 'tiles')
		await expect(page.getByRole('complementary', { name: 'Preview' })).toHaveCount(0)
		const at = () => activeRow(page).getAttribute('data-index').then(Number)
		await page.keyboard.press('ArrowRight')
		expect(await at()).toBe(1)
		await page.keyboard.press('ArrowDown')
		expect(await at()).toBe(4)
		await page.keyboard.press('ArrowUp')
		expect(await at()).toBe(1)
		await page.keyboard.press('ArrowLeft')
		await page.keyboard.press('ArrowLeft')
		expect(await at()).toBe(14)
		// Shift+← is the field's.
		await page.keyboard.press('Shift+ArrowLeft')
		expect(await at()).toBe(14)
		// Pictures fill in, every one in the end.
		await expect(list(page).locator('.parasol-palette-tile-picture[data-drawn]')).toHaveCount(15, { timeout: 10_000 })
		await page.keyboard.press('Enter')
		await expect(page.getByText('Ran: Pattern Weave')).toBeVisible()
	})

	test('Recent leads with what ran from here, after the pinned row; a delete and a page are not remembered', async ({ page }) => {
		let field = await openDemo(page)
		await expect.poll(() => groups(page)).not.toContain('Recent')
		await expect.poll(() => names(page).then((n) => n[0])).toBe('Back to Quarterly plan')
		await field.pressSequentially('export')
		await page.keyboard.press('Enter')
		await expect(page.getByText('Ran: Export')).toBeVisible()
		field = await openDemo(page)
		await field.pressSequentially('delete')
		await page.keyboard.press('Enter')
		field = await openDemo(page)
		await field.pressSequentially('pattern')
		await page.keyboard.press('Enter')
		await page.getByPlaceholder('Pick a pattern').pressSequentially('dots')
		await page.keyboard.press('Enter')
		await expect(page.getByText('Ran: Pattern Dots')).toBeVisible()
		await openDemo(page)
		await expect.poll(() => groups(page).then((g) => g[0])).toBe('Recent')
		await expect.poll(() => names(page).then((n) => n.slice(0, 3))).toEqual(['Back to Quarterly plan', 'Dots', 'Export'])
		// A pick on a page says which page.
		await expect(list(page).locator('[data-id="lead:style.pattern/dots"] [data-part="hint"]')).toHaveText('Pick a pattern')
		// Return runs the pinned row, never the last thing run.
		await page.keyboard.press('ArrowDown')
		await page.keyboard.press('Enter')
		await expect(page.getByText('Ran: Pattern Dots')).toBeVisible()
	})

	test('with something selected, its actions lead under its name in place of Recent', async ({ page }) => {
		let field = await openDemo(page)
		await field.pressSequentially('export')
		await page.keyboard.press('Enter')
		await page.getByRole('radio', { name: '3 cells' }).click()
		field = await openDemo(page)
		await expect.poll(() => groups(page).then((g) => g[0])).toBe('3 cells')
		await expect.poll(() => groups(page)).not.toContain('Recent')
		await expect.poll(() => names(page).then((n) => n.slice(1, 4))).toEqual(['Shuffle the cells', 'Clear the cells', 'Merge the cells'])
		await page.keyboard.press('Escape')
		await page.getByRole('radio', { name: 'Cell 5' }).click()
		await openDemo(page)
		// Merge can't run on one cell, so it isn't offered.
		await expect.poll(() => names(page).then((n) => n.slice(1, 3))).toEqual(['Shuffle the cells', 'Clear the cells'])
		await expect.poll(() => groups(page)).toContain('Cell 5')
	})

	test('passes axe on the commands, a page with its preview, a page of tiles and no-match rows', async ({ page }) => {
		const check = async (state: string) => {
			const { violations } = await new AxeBuilder({ page }).include('.parasol-palette').analyze()
			return violations.flatMap((v) => v.nodes.map((n) => `${state}: ${v.id} ${n.target.join(' ')}: ${v.help}`))
		}
		const found: string[] = []
		const field = await openDemo(page)
		found.push(...(await check('commands')))
		await field.pressSequentially('color')
		await page.keyboard.press('Enter')
		await expect(page.getByRole('complementary', { name: 'Preview' }).locator('img')).toHaveCount(1)
		found.push(...(await check('page')))
		await page.keyboard.press('Escape')
		await field.pressSequentially('pattern')
		await page.keyboard.press('Enter')
		await expect(list(page)).toHaveAttribute('data-view', 'tiles')
		found.push(...(await check('tiles')))
		await page.keyboard.press('Escape')
		await field.pressSequentially('zebra')
		await expect.poll(() => groups(page)).toEqual(['Nothing matches “zebra”'])
		found.push(...(await check('no match')))
		expect(found, found.join('\n')).toEqual([])
	})
	test('category colors: each group’s icon on a 24px tile of its hue, names lined up with the plain rows', async ({ page }) => {
		await openDemo(page)
		const rows = await list(page).evaluate((el) =>
			[...el.querySelectorAll<HTMLElement>('.parasol-palette-row')].map((row) => {
				const tile = row.querySelector<HTMLElement>('.parasol-palette-hue')!
				// Layout px (offset*), not the box on screen: the palette scales in as it opens.
				return {
					hue: tile.dataset.hue ?? null,
					tile: [tile.offsetWidth, tile.offsetHeight],
					bg: getComputedStyle(tile).backgroundColor,
					h: row.offsetHeight,
					x: row.querySelector<HTMLElement>('.parasol-palette-label')!.offsetLeft - row.offsetLeft,
				}
			}),
		)
		const hues = new Set(rows.map((r) => r.hue))
		for (const h of ['teal', 'amber', 'violet', null]) expect(hues.has(h), `a ${h ?? 'plain'} row`).toBe(true)
		for (const r of rows) expect(r.tile).toEqual([24, 24])
		expect(rows.filter((r) => r.hue).every((r) => r.bg !== 'rgba(0, 0, 0, 0)')).toBe(true)
		expect(new Set(rows.map((r) => r.h)).size).toBe(1)
		expect(new Set(rows.map((r) => r.x)).size).toBe(1)
		// Off, the rows are as they were: no tiles.
		await page.keyboard.press('Escape')
		await page.getByText('Category colors').click()
		await openDemo(page)
		await expect(list(page).locator('.parasol-palette-hue')).toHaveCount(0)
	})
})

// Rule 86: a long list draws only the rows near the view, and the keys still reach every row.
test.describe('CommandPalette: a long list', () => {
	const ids = (page: Page) =>
		page.evaluate(() => {
			const list = document.getElementById('parasol-palette-list')!
			const field = document.querySelector<HTMLElement>('[role="combobox"]')!
			const desc = field.getAttribute('aria-activedescendant')
			return { drawn: list.querySelectorAll('[role="option"]').length, desc, there: !!desc && !!document.getElementById(desc) }
		})

	test('draws a window of rows; keys reveal undrawn ones and the active descendant is always drawn', async ({ page }) => {
		await page.goto('/#/perf?part=palette&rows=500')
		const field = page.getByRole('combobox')
		await expect(field).toBeFocused()
		await expect(page.getByRole('option').first()).toBeVisible()
		expect((await ids(page)).drawn).toBeLessThan(60)
		// The last row is 499 rows down and not drawn until ⌘↓ moves there.
		await page.keyboard.press('ControlOrMeta+ArrowDown')
		await expect.poll(() => state(page).then((s) => s.active)).toBe(499)
		// The last row scrolls the list to its very end.
		await expect.poll(() => state(page).then((s) => s.max - s.scrollTop)).toBeLessThanOrEqual(1)
		expect(await ids(page)).toMatchObject({ desc: 'parasol-palette-499', there: true })
		const { perPage } = await state(page)
		for (let i = 1; i <= 3; i++) {
			await page.keyboard.press('PageUp')
			await expect.poll(() => state(page).then((s) => s.active)).toBe(499 - i * perPage)
			await expectClear(page)
			expect((await ids(page)).there).toBe(true)
		}
		// ↓ past the end wraps to the first row, back at the top.
		await page.keyboard.press('ControlOrMeta+ArrowDown')
		await page.keyboard.press('ArrowDown')
		await expect.poll(() => state(page).then((s) => s.active)).toBe(0)
		await expectClear(page)
		// Scrolled away from the highlight, the field names no option rather than one that isn't there.
		await page.evaluate(() => (document.getElementById('parasol-palette-list')!.scrollTop = 8000))
		await expect.poll(() => ids(page).then((s) => s.desc)).toBeNull()
		await page.keyboard.press('ArrowDown')
		await expect.poll(() => state(page).then((s) => s.active)).toBe(1)
		await expectClear(page)
		expect(await ids(page)).toMatchObject({ desc: 'parasol-palette-1', there: true })
		// A search is drawn the same way, from its top.
		await field.pressSequentially('Work 4')
		await expect(page.getByRole('option').first()).toContainText('Work 4')
		expect(await state(page).then((s) => s.scrollTop)).toBe(0)
		expect((await ids(page)).drawn).toBeLessThan(60)
	})
})

test.describe('CommandPalette: a picker page tries each row live', () => {
	test('Set theme… opens on the theme in use, shows the highlighted theme, puts it back on Esc, keeps a pick', async ({ page }) => {
		await page.goto('/#/all')
		await page.evaluate(() => localStorage.setItem('parasol-catalog:theme', JSON.stringify({ choice: 'light' })))
		await page.reload()
		await expect(page.getByRole('option').first()).toBeVisible()
		const root = page.locator('html')
		await page.keyboard.press('ControlOrMeta+k')
		await page.getByPlaceholder(PLACEHOLDER).pressSequentially('set theme')
		await page.keyboard.press('Enter')
		await expect(page.getByPlaceholder('Set theme…')).toBeFocused()
		const active = page.locator('#parasol-palette-list [aria-selected="true"]')
		await expect(active).toContainText('Light')
		await expect(active.locator('[data-part="current"]')).toHaveCount(1)
		await page.keyboard.press('ArrowDown')
		await expect(active).toContainText('Dark')
		await expect(root).toHaveClass(/parasol-dark/)
		await page.keyboard.press('Escape')
		await expect(root).not.toHaveClass(/parasol-dark/)
		// Again, and choose it.
		await page.getByPlaceholder(PLACEHOLDER).pressSequentially('set theme')
		await page.keyboard.press('Enter')
		await page.keyboard.press('ArrowDown')
		await page.keyboard.press('Enter')
		await expect(page.getByPlaceholder('Set theme…')).toHaveCount(0)
		await expect(root).toHaveClass(/parasol-dark/)
		await expect.poll(() => page.evaluate(() => localStorage.getItem('parasol-catalog:theme'))).toContain('dark')
		await page.evaluate(() => localStorage.setItem('parasol-catalog:theme', JSON.stringify({ choice: 'light' })))
	})

	test('a placeholder too long for the field ends in “…” while the field has focus', async ({ page }) => {
		await openPalette(page)
		await page.addStyleTag({ content: ':root { --parasol-palette-width: 14rem }' })
		const shown = page.locator('.parasol-palette-placeholder')
		await expect(shown).toHaveText(PLACEHOLDER)
		await expect(shown).toHaveCSS('text-overflow', 'ellipsis')
		const box = await shown.evaluate((el) => {
			const field = el.parentElement!.querySelector('input')!
			return { cut: el.scrollWidth > el.clientWidth, own: getComputedStyle(field, '::placeholder').opacity, left: el.getBoundingClientRect().left - field.getBoundingClientRect().left, over: el.getBoundingClientRect().right - field.getBoundingClientRect().right }
		})
		expect(box).toEqual({ cut: true, own: '0', left: 0, over: 0 })
		await page.keyboard.type('e')
		await expect(shown).toHaveCount(0)
	})
})

markKnown()
