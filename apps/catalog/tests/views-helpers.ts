import { expect, type Locator, type Page } from '@playwright/test'
import { WORK_COLOR } from './museum-mock.palette'

/** The catalog's starter views that show one layout each, by that layout (rule 100 named them for what they show). */
export const STARTER: Record<string, string> = { List: 'Feature list', Gallery: 'Pictures', Board: 'By status' }

/** Sets the current view's layout in its settings, Layout (rule 100: never a second row of layout tabs, nor the view's menu), and closes them. */
export async function pickLayout(page: Page, label: string, within?: Locator) {
	const scope = within ?? page
	const panel = scope.getByTestId('settings-panel').first()
	if (!(await panel.isVisible())) await scope.getByTestId('settings-toggle').first().click()
	await panel.getByTestId('settings-layout').click()
	await chooseLayout(page, panel, label)
	await panel.getByTestId('settings-close').click()
}

/** Picks a layout from Layout settings' Layout type dropdown (open on the Layout page): its cards are in a popover. */
export async function chooseLayout(page: Page, panel: Locator, label: string) {
	await panel.getByTestId('layout-kind').click()
	await page.getByTestId('layout-kind-popup').locator(`[data-gallery-card="${label.toLowerCase()}"]`).click()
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

/**
 * The app's own New (ViewHost's `addRow`, as a toolbar button or a command calls it) on the perf
 * page's view (`#/perf?rows=…&kind=…`); hands back the new row's id once it is in view with the caret
 * in its title: a table's title cell, the title on a card or a list row. Every layout.
 */
export async function newRowInEdit(page: Page) {
	await expect(page.locator('[data-row-id]').first()).toBeVisible()
	const id = await page.evaluate(() => (window as unknown as { __perf: { addRow: () => string | undefined } }).__perf.addRow())
	const row = page.locator(`[data-row-id="${id}"]`).first()
	await expect(row).toBeInViewport()
	await expect(page.locator(':focus')).toBeEditable()
	await expect(row.locator(':focus')).toHaveCount(1)
	return id!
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

/** What a probe saw on one frame, and whether the frame came after the first click or key since sampling began. */
export type Sample<T> = { after: boolean; value: T }

/**
 * Runs `probe(arg)` in the page on every frame (requestAnimationFrame) from now on. Like
 * `page.evaluate`'s function, the probe can use only its argument. `read()` returns the samples so
 * far, `stop()` ends sampling and returns them all.
 */
export async function sampleFrames<T, A>(page: Page, probe: (arg: A) => T, arg: A) {
	await page.evaluate(
		([source, arg]) => {
			const probe = new Function(`return (${source})`)() as (arg: unknown) => unknown
			const run = { samples: [] as { after: boolean; value: unknown }[], on: true, after: false }
			;(window as unknown as { frameSampler: typeof run }).frameSampler = run
			for (const type of ['click', 'keydown']) addEventListener(type, () => (run.after = true), { capture: true, once: true })
			const frame = () => {
				if (!run.on) return
				run.samples.push({ after: run.after, value: probe(arg) })
				requestAnimationFrame(frame)
			}
			requestAnimationFrame(frame)
		},
		[probe.toString(), arg] as const,
	)
	const read = (stop: boolean) =>
		page.evaluate((stop) => {
			const run = (window as unknown as { frameSampler: { samples: Sample<T>[]; on: boolean } }).frameSampler
			if (stop) run.on = false
			return run.samples
		}, stop)
	return { read: () => read(false), stop: () => read(true) }
}

/** One frame of an element, as `framesUntilSettled` samples it. */
export type Frame = {
	/** Whether the frame came after the action's click or key. */
	after: boolean
	/** The element's box (x, y, width, height), or null while there is none. */
	box: number[] | null
	/** Which element it is: a new number when it was mounted again. */
	node: number
	/** How much it draws: its laid-out elements and its text. */
	drawn: string
	/** Its opacity, its ancestors' included. */
	opacity: number
	/** A view transition was drawing the page in place of the DOM. */
	transition: boolean
}

/** Frames in a row that look the same before a sample counts as settled. */
const SETTLED_FRAMES = 20

/** `selector`'s element on one frame (runs in the page). */
function frameOf(selector: string): Omit<Frame, 'after'> {
	const w = window as unknown as { frameNodes?: WeakMap<Element, number>; frameMounts?: number }
	const nodes = (w.frameNodes ??= new WeakMap())
	const el = document.querySelector(selector)
	if (el && !nodes.has(el)) nodes.set(el, (w.frameMounts = (w.frameMounts ?? 0) + 1))
	const r = el?.getBoundingClientRect()
	let opacity = 1
	for (let e = el; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity)
	return {
		box: r ? [r.x, r.y, r.width, r.height].map(Math.round) : null,
		node: el ? nodes.get(el)! : 0,
		drawn: el ? `${[...el.querySelectorAll('*')].filter((e) => e.getClientRects().length).length} ${el.textContent?.length}` : '',
		opacity: Math.round(opacity * 100) / 100,
		transition: document.getAnimations().some((a) => (a.effect as KeyframeEffect | null)?.pseudoElement?.startsWith('::view-transition')),
	}
}

/**
 * Samples `selector` on every frame while `act` runs and after, until it has stayed the same for
 * SETTLED_FRAMES with no view transition running, however long that takes within the test's time.
 * The last frame is the settled one.
 */
export async function framesUntilSettled(page: Page, selector: string, act: () => Promise<unknown>): Promise<Frame[]> {
	const sampler = await sampleFrames(page, frameOf, selector)
	await act()
	const settled = (frames: Frame[]) => {
		const tail = frames.slice(-SETTLED_FRAMES - 1)
		return tail.length > SETTLED_FRAMES && tail.every((f) => f.after && !f.transition && JSON.stringify(f) === JSON.stringify(tail[0]))
	}
	const frames = async () => (await sampler.read()).map((s) => ({ after: s.after, ...s.value }))
	await expect.poll(async () => settled(await frames()), { timeout: 0 }).toBe(true)
	return (await sampler.stop()).map((s) => ({ after: s.after, ...s.value }))
}

/** Counts the frames, until the returned stop(), in which no picture matching `selector` is painted. */
export async function countBlankFrames(page: Page, selector: string) {
	const sampler = await sampleFrames(
		page,
		(pictures: string) => ![...document.querySelectorAll<HTMLImageElement>(pictures)].some((img) => img.complete && img.naturalWidth > 0),
		selector,
	)
	return async () => {
		const blank = (await sampler.stop()).map((sample) => sample.value)
		return { all: blank.length, blank: blank.filter(Boolean).length }
	}
}

/** The museum data's pictures, as the Collection page asks for them. */
export const MUSEUM_MEDIA = '/__catalog/museum/media'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const DEPARTMENTS = ['paintings', 'prints']

function work(index: number) {
	const image = { src: `${MUSEUM_MEDIA}/w${index}.png`, thumb: `${MUSEUM_MEDIA}/w${index}-thumb.png`, color: WORK_COLOR, width: 1, height: 1, title: `Work ${index}`, page: '', source: '', credit: { name: '', license: 'CC0' } }
	const values = { name: `Work ${index}`, image, artist: null, department: `department:${DEPARTMENTS[index % DEPARTMENTS.length]}`, tags: [], date: null, year: 1800 + index, medium: null, classification: null, culture: null, dimensions: null, creditLine: null, accession: null, link: '', pictures: 1 }
	return { id: `w${index}`, values }
}

/** The catalog's Collection page over `works` works whose pictures arrive `delay` ms after they're asked for. */
export async function slowCollection(page: Page, works: number, delay: number) {
	await page.route('**/__catalog/museum/artworks.json', (route) => route.fulfill({ json: { rows: Array.from({ length: works }, (_, index) => work(index)) } }))
	await page.route('**/__catalog/museum/departments.json', (route) => route.fulfill({ json: { rows: DEPARTMENTS.map((id) => ({ id, values: { name: id } })) } }))
	await page.route(/__catalog\/museum\/(artists|tags)\.json/, (route) => route.fulfill({ json: { rows: [] } }))
	await page.route(`**${MUSEUM_MEDIA}/**`, async (route) => {
		await new Promise((done) => setTimeout(done, delay))
		await route.fulfill({ body: PNG, contentType: 'image/png' })
	})
	await page.goto('/#/collection')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:museum-views'))
	await page.reload()
}

/**
 * Counts the frames, until the returned stop(), in which a card in view shows neither its picture
 * nor its placeholder color: an empty cover box.
 */
export async function countBareCardFrames(page: Page) {
	const sampler = await sampleFrames(
		page,
		() =>
			[...document.querySelectorAll<HTMLElement>('[data-testid="card"] .parasol-record-card-cover')].filter((cover) => {
				const box = cover.getBoundingClientRect()
				if (box.bottom <= 0 || box.top >= innerHeight || box.right <= 0 || box.left >= innerWidth) return false
				const img = cover.querySelector('img')
				return !(img?.complete && img.naturalWidth > 0) && !cover.hasAttribute('data-placeholder')
			}).length,
		null,
	)
	return async () => {
		const bare = (await sampler.stop()).map((sample) => sample.value)
		return { all: bare.length, bare: bare.filter(Boolean).length }
	}
}

/** Waits until the page takes the pointer again: a menu that just closed holds it off for a moment, so a click right after lands on nothing. */
export async function pointerFree(page: Page) {
	await page.waitForFunction(() => getComputedStyle(document.body).pointerEvents !== 'none')
}

/** Waits for every animation that ends (a reorder's glide, a chevron's turn) to finish. */
export async function settled(page: Page) {
	await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== 'running' || animation.effect?.getComputedTiming().endTime === Infinity))
}

/** Folds and unfolds each group in turn and lists each heading that didn't stay put or, below a stacked group, didn't move by exactly the height of the rows it shows. */
export async function headingShifts(headings: Locator) {
	const page = headings.page()
	// Each heading's place in its scrolled content, not on screen: a click that scrolls to reach a toggle isn't a shift.
	const corners = async () => {
		await settled(page)
		return headings.evaluateAll((els) =>
			els.map((el) => {
				const box = el.getBoundingClientRect()
				let left = box.left
				let top = box.top
				for (let up = el.parentElement; up; up = up.parentElement) {
					left += up.scrollLeft
					top += up.scrollTop
				}
				return { left: Math.round(left), top: Math.round(top) }
			}),
		)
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
		const toggle = () => headings.nth(group).locator('[aria-expanded]:not([aria-haspopup]), [aria-label^="Collapse"]').first().click()
		await toggle()
		await compare('folded', group, shown[group])
		await toggle()
		await compare('unfolded', group, 0)
	}
	return shifts
}

/**
 * Overlay scrollbars, as macOS draws them by default: the scrollbar takes no room. The kit's
 * scrollbar (scrollbars.css) is a classic one with a 14px gutter; this gives it none, until `off()`.
 */
export async function overlayScrollbars(page: Page) {
	const tag = await page.addStyleTag({ content: '*::-webkit-scrollbar { width: 0 !important; height: 0 !important; }' })
	return { off: () => tag.evaluate((el) => el.remove()) }
}

/**
 * A page scroll's edges (PageShell's `.dv-scroll`, or any scroll with a centered column and a
 * full-bleed child): how far the full-bleed child (`bleed`, the cover) starts from the scroll's
 * start edge, the column's (`column`) distances to the scroll's two sides, and the scrollbar's room.
 * A full-bleed child touches the start edge (`bleedStart` 0) and the column is centered
 * (`left` = `right`) whether the scrollbar takes room or not.
 */
export async function pageEdges(scroll: Locator, { column = '.dv-inner', bleed = '.dv-hero' } = {}) {
	return scroll.evaluate(
		async (el, [column, bleed]) => {
			// Two frames, so what the page sets from its new size (a ResizeObserver's work) is in.
			await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
			const pane = el.getBoundingClientRect()
			const col = el.querySelector(column)!.getBoundingClientRect()
			const hero = el.querySelector(bleed)?.getBoundingClientRect()
			return {
				left: col.left - pane.left,
				right: pane.right - col.right,
				bleedStart: hero ? hero.left - pane.left : null,
				bleedEnd: hero ? pane.right - hero.right : null,
				bars: el.offsetWidth - el.clientWidth,
				scrolls: el.scrollHeight > el.clientHeight,
			}
		},
		[column, bleed] as const,
	)
}

/** Checks `pageEdges`: the full-bleed child (when there is one) touches the start edge and stops at the scrollbar, and the column is centered within a pixel. */
export function expectPageCentered(edges: Awaited<ReturnType<typeof pageEdges>>, { bleeds = true } = {}) {
	expect(Math.abs(edges.left - edges.right), `column ${edges.left}px from the left, ${edges.right}px from the right`).toBeLessThanOrEqual(1)
	if (bleeds && edges.bleedStart !== null) {
		expect(edges.bleedStart, 'full-bleed child to the start edge').toBeLessThanOrEqual(0.5)
		expect(Math.abs(edges.bleedEnd! - edges.bars), 'full-bleed child to the scrollbar').toBeLessThanOrEqual(0.5)
	}
}

/**
 * A finger on the page, through Chromium's touch input (Playwright's touchscreen only taps): `down`
 * puts it at a point, `rest` holds it there, `move` slides it to another point in small steps (as a
 * finger moves, so a drag sees each step), `up` lifts it.
 */
export async function finger(page: Page) {
	const cdp = await page.context().newCDPSession(page)
	let at = { x: 0, y: 0 }
	const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
		cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
	return {
		async down(x: number, y: number) {
			at = { x, y }
			await send('touchStart', x, y)
		},
		/** Rests where it is: past the long press (500ms) by default. */
		rest: (ms = 650) => page.waitForTimeout(ms),
		async move(x: number, y: number, steps = 12) {
			const from = at
			for (let i = 1; i <= steps; i++) {
				at = { x: from.x + ((x - from.x) * i) / steps, y: from.y + ((y - from.y) * i) / steps }
				await send('touchMove', at.x, at.y)
				await page.waitForTimeout(16)
			}
		},
		async up() {
			await send('touchEnd', at.x, at.y)
			await cdp.detach()
		},
	}
}

/** The middle of an element, for a finger to press (`finger`). */
export async function middleOf(el: Locator) {
	const box = (await el.boundingBox())!
	return { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 20) }
}
