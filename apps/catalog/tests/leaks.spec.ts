import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { fixmeKnown } from './fixme'
import { exampleIds, opened, remount, TRIGGERS } from './examples'

// Every example, alone (#/solo/<entry id>), worked hard: mounted and unmounted, each thing it
// opens opened and closed, unmounted while open, and its buttons hovered and left. After a
// full round of that work as a warm-up (so whatever is made once and kept, like a tooltip's
// layer, is already there) the page is measured; after a second round it's measured again and must be back where it
// was: the same listeners on window and document, no animation frame left pending, the same
// children and attributes on <body>, nothing left open, and (after GC) no steady growth in DOM
// nodes or listeners. Counts come from the Chrome DevTools Protocol, so Chromium only.

const CYCLES = 10
const TRIGGERS_TRIED = 3
const HOVERED = 3
/** Allowed growth over the whole run: less than one node or listener left per cycle is noise. */
const SLACK = CYCLES

test.skip(({ browserName }) => browserName !== 'chromium', 'counts come from CDP')
test.describe.configure({ mode: 'parallel', timeout: 120_000 })

// Animation frames asked for and not yet run or cancelled.
const trackFrames = () => {
	const pending = new Set<number>()
	;(window as unknown as { __pendingFrames: Set<number> }).__pendingFrames = pending
	const raf = window.requestAnimationFrame.bind(window)
	const caf = window.cancelAnimationFrame.bind(window)
	window.requestAnimationFrame = (cb) => {
		const id = raf((t) => {
			pending.delete(id)
			cb(t)
		})
		pending.add(id)
		return id
	}
	window.cancelAnimationFrame = (id) => {
		pending.delete(id)
		caf(id)
	}
}

async function measure(page: Page, cdp: CDPSession) {
	await page.mouse.move(0, 0)
	await page.waitForTimeout(600)
	await cdp.send('HeapProfiler.collectGarbage')
	const { metrics } = await cdp.send('Performance.getMetrics')
	const metric = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0
	const listeners: Record<string, number> = {}
	for (const target of ['window', 'document']) {
		// In an object group released straight after: DevTools would otherwise keep each handler,
		// and with it whatever the handler closes over, alive into the next count.
		const { result } = await cdp.send('Runtime.evaluate', { expression: target, objectGroup: 'leaks' })
		const { listeners: found } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId! })
		for (const l of found) listeners[`${target} ${l.type}`] = (listeners[`${target} ${l.type}`] ?? 0) + 1
	}
	await cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'leaks' })
	const dom = await page.evaluate(() => {
		const attrs = (el: Element) => [...el.attributes].map((a) => `${a.name}=${a.value}`).sort().join(' ')
		return {
			frames: (window as unknown as { __pendingFrames: Set<number> }).__pendingFrames.size,
			body: [`<body ${attrs(document.body)}>`, `<html ${attrs(document.documentElement)}>`, ...[...document.body.children].map((el) => `<${el.tagName.toLowerCase()} ${attrs(el)}>`)],
		}
	})
	return { nodes: metric('Nodes'), jsListeners: metric('JSEventListeners'), listeners, ...dom, open: await opened(page).count() }
}

/** Opens trigger `i`; false when it isn't there or nothing opens. */
async function open(page: Page, i: number) {
	const trigger = page.locator(TRIGGERS).nth(i)
	if (!(await trigger.isVisible().catch(() => false))) return false
	await trigger.click()
	return expect(opened(page).first())
		.toBeVisible({ timeout: 1000 })
		.then(() => true)
		.catch(() => false)
}

async function close(page: Page) {
	for (let i = 0; i < 3 && (await opened(page).count()); i++) {
		await page.keyboard.press('Escape')
		await page.waitForTimeout(100)
	}
}

/** Mounts, opens, unmounts while open and hovers, `n` times each. */
async function work(page: Page, id: string, n: number) {
	for (let c = 0; c < n; c++) await remount(page, id)
	const triggers = Math.min(TRIGGERS_TRIED, await page.locator(TRIGGERS).count())
	for (let i = 0; i < triggers; i++) {
		for (let c = 0; c < n; c++) {
			if (!(await open(page, i))) break
			await close(page)
		}
		for (let c = 0; c < Math.ceil(n / 2); c++) {
			if (!(await open(page, i))) break
			await remount(page, id)
		}
	}
	const buttons = page.getByTestId('solo').getByRole('button')
	const hovered = Math.min(HOVERED, await buttons.count())
	for (let c = 0; c < n; c++) {
		for (let i = 0; i < hovered; i++) await buttons.nth(i).hover({ timeout: 1000 }).catch(() => {})
		await page.mouse.move(0, 0)
	}
	if (hovered) {
		await buttons.first().hover({ timeout: 1000 }).catch(() => {})
		await remount(page, id)
	}
	await close(page)
}

for (const id of exampleIds.filter((id) => !id.startsWith('theme:'))) {
	test(`${id} leaves nothing behind`, async ({ page }) => {
		await page.addInitScript(trackFrames)
		const cdp = await page.context().newCDPSession(page)
		await cdp.send('Performance.enable')
		await page.goto(`/#/solo/${id}`)
		await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', id)

		await work(page, id, CYCLES)
		const before = await measure(page, cdp)
		await work(page, id, CYCLES)
		const after = await measure(page, cdp)

		const problems: string[] = []
		for (const key of new Set([...Object.keys(before.listeners), ...Object.keys(after.listeners)]))
			if ((after.listeners[key] ?? 0) > (before.listeners[key] ?? 0)) problems.push(`${key} listeners: ${before.listeners[key] ?? 0} → ${after.listeners[key]}`)
		if (after.frames > before.frames) problems.push(`animation frames pending: ${before.frames} → ${after.frames}`)
		if (after.open) problems.push(`${after.open} popup(s) still open`)
		const gone = before.body.filter((b) => !after.body.includes(b))
		const added = after.body.filter((b) => !before.body.includes(b))
		if (gone.length || added.length) problems.push(`<body> changed:\n  - ${gone.join('\n  - ')}\n  + ${added.join('\n  + ')}`)
		if (after.nodes - before.nodes > SLACK) problems.push(`DOM nodes after GC: ${before.nodes} → ${after.nodes}`)
		if (after.jsListeners - before.jsListeners > SLACK) problems.push(`event listeners after GC: ${before.jsListeners} → ${after.jsListeners}`)
		expect(problems, problems.join('\n')).toEqual([])
	})
}

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
