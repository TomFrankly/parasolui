import { expect, type Locator, type Page } from '@playwright/test'

/** The catalog's starter views that show one layout each, by that layout (rule 100 named them for what they show). */
export const STARTER: Record<string, string> = { List: 'Feature list', Gallery: 'Pictures', Board: 'By status' }

/** Sets the current view's layout in its settings, Layout (rule 100: never a second row of layout tabs, nor the view's menu), and closes them. */
export async function pickLayout(page: Page, label: string, within?: Locator) {
	const scope = within ?? page
	const panel = scope.getByTestId('settings-panel').first()
	if (!(await panel.isVisible())) await scope.getByTestId('settings-toggle').first().click()
	await panel.getByTestId('settings-layout').click()
	await panel.getByTestId(`layout-kind-${label.toLowerCase()}`).click()
	await panel.getByTestId('settings-close').click()
}

/** Opens the current view's settings on a page (Properties and Group have no toolbar buttons: they're in Settings). */
export async function settingsPage(page: Page, id: 'fields' | 'group' | 'layout' | 'filter' | 'sort', within?: Locator) {
	const scope = within ?? page
	const panel = scope.getByTestId('settings-panel').first()
	if (!(await panel.isVisible())) await scope.getByTestId('settings-toggle').first().click()
	await panel.getByTestId(`settings-${id}`).click()
}

/** Opens a catalog view by its sidebar name, on fresh sample data. */
export async function openView(page: Page, name: string) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText(name, { exact: true }).first().click()
}

/** Groups the current view by a field, in its settings. */
export async function groupBy(page: Page, field: string) {
	await settingsPage(page, 'group')
	await page.getByTestId('group-field').click()
	await page.getByTestId(`group-by-${field}`).click()
	await page.getByTestId('settings-close').click()
}

/** The first `item` in each of `containers`, each scrolled into view first so a row window draws it. */
export async function firstIn(containers: Locator, item: string) {
	const firsts: Locator[] = []
	for (const container of await containers.all()) {
		await container.scrollIntoViewIfNeeded()
		const items = container.locator(item)
		if (await items.count()) firsts.push(items.first())
	}
	return firsts
}

/** Hovers each target and lists the ones another element draws over (corners, edges, center). */
export async function covered(targets: Locator[]) {
	const found: string[] = []
	for (const [index, target] of targets.entries()) {
		await target.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }))
		await target.hover()
		const over = await target.evaluate((el) => {
			const box = el.getBoundingClientRect()
			const left = Math.max(box.left, 0)
			const right = Math.min(box.right, innerWidth)
			for (const y of [box.top + 1, box.top + box.height / 2, box.bottom - 1])
				for (const x of [left + 8, (left + right) / 2, right - 8]) {
					const top = document.elementFromPoint(x, y)
					if (top && !el.contains(top)) return `${Math.round(y - box.top)}px down: ${top.className || top.tagName}`
				}
			return ''
		})
		if (over) found.push(`${index}: ${over}`)
	}
	return found
}

/** Every group heading a view draws: a board column's or sub-group's, a gallery's, a list's or table's. */
const GROUP_HEADS = '.dv-head, .dv-sub-head, .parasol-group-header'
/** A heading's count: the first of these in it (a measure after it shares the board's class). */
const GROUP_COUNT = '.parasol-group-count, .dv-count, .dv-sub-count'

/**
 * Gives every group heading on the page a name far longer than any column, then lists the ones that
 * break: more than one line, a count that isn't a bare number, or a count cut off or pushed out.
 */
export async function groupHeadProblems(page: Page) {
	await expect(page.locator(GROUP_HEADS).first()).toBeVisible()
	return page.evaluate(
		([heads, count]) => {
			const longName = ' and the rest of a group name long enough to outrun every column'.repeat(3)
			const found: string[] = []
			for (const head of document.querySelectorAll<HTMLElement>(heads)) {
				const counter = head.querySelector<HTMLElement>(count)
				const walker = document.createTreeWalker(head, NodeFilter.SHOW_TEXT)
				const texts: Text[] = []
				while (walker.nextNode()) if (walker.currentNode.textContent!.trim()) texts.push(walker.currentNode as Text)
				const name = texts.find((text) => !counter?.contains(text))
				if (name) name.data += longName
				const lines = texts.flatMap((text) => {
					const range = document.createRange()
					range.selectNodeContents(text)
					return [...range.getClientRects()].filter((rect) => rect.width > 0)
				})
				const label = `${head.className.split(' ')[0]} "${name?.data.slice(0, 20)}"`
				const top = Math.max(...lines.map((rect) => rect.top))
				if (top >= Math.min(...lines.map((rect) => rect.bottom))) found.push(`${label}: more than one line`)
				if (!counter) continue
				const said = counter.textContent!.trim()
				if (!/^[\d,]+$/.test(said)) found.push(`${label}: count reads "${said}"`)
				const box = counter.getBoundingClientRect()
				const edge = Math.min(head.getBoundingClientRect().right, head.parentElement!.getBoundingClientRect().right)
				if (counter.scrollWidth > counter.clientWidth || box.right > edge || box.width === 0) found.push(`${label}: count cut off`)
			}
			return found
		},
		[GROUP_HEADS, GROUP_COUNT],
	)
}

/** Counts the frames, until the returned stop(), in which no picture matching `selector` is painted. */
export async function countBlankFrames(page: Page, selector: string) {
	await page.evaluate((pictures) => {
		const tally = { all: 0, blank: 0, on: true }
		;(window as unknown as { blankFrames: typeof tally }).blankFrames = tally
		const frame = () => {
			const shown = [...document.querySelectorAll<HTMLImageElement>(pictures)]
			tally.all++
			if (!shown.some((img) => img.complete && img.naturalWidth > 0)) tally.blank++
			if (tally.on) requestAnimationFrame(frame)
		}
		requestAnimationFrame(frame)
	}, selector)
	return () =>
		page.evaluate(() => {
			const tally = (window as unknown as { blankFrames: { all: number; blank: number; on: boolean } }).blankFrames
			tally.on = false
			return { all: tally.all, blank: tally.blank }
		})
}

/** Waits for every animation that ends (a reorder's glide, a chevron's turn) to finish. */
export async function settled(page: Page) {
	await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== 'running' || animation.effect?.getComputedTiming().endTime === Infinity))
}

/** Folds and unfolds each group in turn and lists each heading that didn't stay put or, below a stacked group, didn't move by exactly the height of the rows it shows. */
export async function headingShifts(headings: Locator) {
	const page = headings.page()
	const corners = async () => {
		await settled(page)
		return headings.evaluateAll((els) => els.map((el) => ({ left: Math.round(el.getBoundingClientRect().left), top: Math.round(el.getBoundingClientRect().top) })))
	}
	// From the first row under a heading to the last, before the next heading: what folding takes away.
	const shownHeights = () =>
		headings.evaluateAll((els) =>
			els.map((head, index) => {
				const nextHead = els[index + 1]
				const boxes = [...document.querySelectorAll('[role="row"]')]
					.filter((row) => !head.contains(row) && head.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING && (!nextHead || nextHead.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_PRECEDING))
					.map((row) => row.getBoundingClientRect())
				return boxes.length ? Math.round(Math.max(...boxes.map((box) => box.bottom)) - Math.min(...boxes.map((box) => box.top))) : 0
			}),
		)
	const open = await corners()
	const shown = await shownHeights()
	const stacked = open.every((corner, index) => index === 0 || corner.top > open[index - 1].top)
	const shifts: string[] = []
	const roundingSlack = 1
	const compare = async (state: string, group: number, shift: number) => {
		for (const [index, corner] of (await corners()).entries()) {
			const below = index > group
			if (below && !stacked) continue
			const want = { left: open[index].left, top: open[index].top - (below ? shift : 0) }
			if (Math.abs(corner.left - want.left) > roundingSlack || Math.abs(corner.top - want.top) > roundingSlack)
				shifts.push(`group ${group} ${state}: heading ${index} at ${corner.left},${corner.top}, not ${want.left},${want.top}`)
		}
	}
	for (let group = 0; group < open.length; group++) {
		const toggle = () => headings.nth(group).locator('[aria-expanded], [aria-label^="Collapse"]').first().click()
		await toggle()
		await compare('folded', group, shown[group])
		await toggle()
		await compare('unfolded', group, 0)
	}
	return shifts
}
