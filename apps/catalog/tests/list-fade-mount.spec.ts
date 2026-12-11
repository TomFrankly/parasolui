// listFade mounts without measuring layout: no forced layout comes from list-fade inside the
// task that mounts a list (the first rows' draw), and the fade is still on the list at the next
// frame, so it shows on the first paint of a list that is clipped. Forced layouts come from a
// Chromium trace with JS stacks, as scroll-bench's --trace reads them.
import { expect, test } from '@playwright/test'

test.skip(({ browserName }) => browserName !== 'chromium', 'forced layouts come from a Chromium trace')

type Frame = { url: string; functionName: string }
type TraceEvent = { name: string; args?: { beginData?: { stackTrace?: Frame[] } } }

test('a mounting list reads no layout and fades on its first frame', async ({ page }) => {
	// The frame after the list appears: the fade is on it by then if it was set before the first paint.
	await page.addInitScript(() => {
		const w = window as unknown as { __fade: string | null }
		const watch = new MutationObserver(() => {
			const list = document.querySelector('[role="listbox"][aria-label="Months"]')
			if (!list) return
			watch.disconnect()
			requestAnimationFrame(() => requestAnimationFrame(() => (w.__fade = `${list.hasAttribute('data-fade-top')}/${list.hasAttribute('data-fade-bottom')}`)))
		})
		watch.observe(document, { childList: true, subtree: true })
	})
	const cdp = await page.context().newCDPSession(page)
	const events: TraceEvent[] = []
	cdp.on('Tracing.dataCollected', (e: { value: TraceEvent[] }) => events.push(...e.value))
	const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r))
	await cdp.send('Tracing.start', {
		categories: 'devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.stack',
		transferMode: 'ReportEvents',
	})
	await page.goto('/#/solo/part:listfade')
	await page.getByRole('listbox', { name: 'Months' }).waitFor()
	await page.waitForFunction(() => !!(window as unknown as { __fade: string | null }).__fade)
	await cdp.send('Tracing.end')
	await done

	const forced = events.filter((e) => e.name === 'Layout' && e.args?.beginData?.stackTrace?.some((f) => /list-fade/.test(f.url)))
	expect(forced.map((e) => e.args!.beginData!.stackTrace!.map((f) => f.functionName).join(' < '))).toEqual([])
	// 12 rows in a 10rem box, scrolled to the top: clipped at the bottom only.
	expect(await page.evaluate(() => (window as unknown as { __fade: string }).__fade)).toBe('false/true')
})
