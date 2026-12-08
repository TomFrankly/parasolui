/**
 * What a screenful of one kit part costs to mount and unmount (#/perf?part=mount, Perf.svelte):
 * scripting ms under 4x CPU throttling (median of RUNS fresh pages), and the exact counts that don't
 * depend on the machine: listeners added on elements and on window/document, observers, DOM nodes,
 * and the JS heap the mounted parts hold (after a GC).
 *
 *   PORT=5619 node tests/perf/kit-mount.mjs [tag,button,checkbox,icon,badge] [rows=1000]
 *   PROFILE=1 also prints the functions that took the most self time while mounting.
 */
import { chromium } from 'playwright'

const port = process.env.PORT || 5330
const parts = (process.argv[2] || 'tag,button,checkbox,icon,badge').split(',')
const rows = Number(process.argv[3] || 1000)
const RUNS = Number(process.env.RUNS || 5)

function probe() {
	const live = {}
	const add = EventTarget.prototype.addEventListener
	const rem = EventTarget.prototype.removeEventListener
	const where = (t) => (t === window ? 'global' : t === document ? 'global' : t instanceof Node ? 'element' : 'other')
	EventTarget.prototype.addEventListener = function (type, fn, opt) {
		const k = where(this)
		live[k] = (live[k] || 0) + 1
		return add.call(this, type, fn, opt)
	}
	EventTarget.prototype.removeEventListener = function (type, fn, opt) {
		const k = where(this)
		live[k] = (live[k] || 0) - 1
		return rem.call(this, type, fn, opt)
	}
	const obs = { observers: 0, observed: 0 }
	for (const n of ['ResizeObserver', 'MutationObserver', 'IntersectionObserver']) {
		const C = window[n]
		window[n] = class extends C {
			constructor(...a) {
				super(...a)
				obs.observers++
			}
			observe(...a) {
				obs.observed++
				return super.observe(...a)
			}
		}
	}
	window.__probe = () => ({ elementListeners: live.element || 0, globalListeners: live.global || 0, ...obs, nodes: document.getElementsByTagName('*').length })
}

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1]
for (const what of parts) {
	const mountMs = [], unmountMs = []
	let counts, self = {}
	for (let r = 0; r < RUNS; r++) {
		const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
		await page.addInitScript(probe)
		await page.goto(`http://localhost:${port}/#/perf?part=mount&what=${what}&rows=${rows}`)
		await page.getByTestId('mount').waitFor({ state: 'attached' })
		await page.evaluate(() => document.fonts.ready)
		const cdp = await page.context().newCDPSession(page)
		// A first mount and unmount, unthrottled and not counted: code and icon data loaded.
		await page.evaluate(() => (__perf.mount(true), __perf.mount(false)))
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
		const heap = async () => (await cdp.send('HeapProfiler.collectGarbage'), (await cdp.send('Runtime.getHeapUsage')).usedSize)
		const heapBefore = await heap()
		const before = await page.evaluate(() => __probe())
		if (process.env.PROFILE && r === 0) {
			await cdp.send('Profiler.enable')
			await cdp.send('Profiler.setSamplingInterval', { interval: 50 })
			await cdp.send('Profiler.start')
		}
		mountMs.push(await page.evaluate(() => __perf.mount(true)))
		if (process.env.PROFILE && r === 0) {
			const { profile: p } = await cdp.send('Profiler.stop')
			const t = new Map()
			for (let i = 0; i < p.samples.length; i++) t.set(p.samples[i], (t.get(p.samples[i]) || 0) + (p.timeDeltas[i] || 0))
			for (const n of p.nodes) {
				const u = (n.callFrame.url || '(native)').replace(/^.*?(packages|node_modules)\//, '$1/').replace(/\?.*$/, '')
				const k = `${u}:${n.callFrame.lineNumber} ${n.callFrame.functionName}`
				self[k] = (self[k] || 0) + (t.get(n.id) || 0) / 1000
			}
		}
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50))))
		const on = await page.evaluate(() => __probe())
		on.heapKB = Math.round(((await heap()) - heapBefore) / 1024)
		before.heapKB = 0
		unmountMs.push(await page.evaluate(() => __perf.mount(false)))
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50))))
		const off = await page.evaluate(() => __probe())
		counts = Object.fromEntries(Object.keys(on).map((k) => [k, on[k] - before[k]]))
		counts.leftAfterUnmount = Object.fromEntries(Object.keys(off).filter((k) => ['elementListeners', 'globalListeners', 'nodes'].includes(k)).map((k) => [k, off[k] - before[k]]))
		await page.close()
	}
	console.log(JSON.stringify({ what, rows, mountMs: Math.round(median(mountMs)), unmountMs: Math.round(median(unmountMs)), ...counts }))
	if (process.env.PROFILE)
		for (const [k, v] of Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, Number(process.env.TOP || 15))) console.log('   ', v.toFixed(1).padStart(7), k.slice(0, 140))
}
await browser.close()
