#!/usr/bin/env node
/**
 * Scroll bench: how the catalog's data views scroll, in real Chrome, under CDP CPU throttling.
 * Standalone (only `playwright`), so it can be pointed at any branch's dev server whether or not
 * that branch has this file. README.md beside it says how to run it and what each number means.
 *
 *   node apps/catalog/tests/perf/scroll-bench.mjs --port 5611 --runs 3 --json out.json
 *   node apps/catalog/tests/perf/scroll-bench.mjs --compare main.json out.json
 *
 * Options
 *   --port <n>        dev server to measure (default 5611)
 *   --runs <n>        measured runs per scenario; medians are reported (default 3). One warm-up
 *                     pass over every page runs first and is thrown away.
 *   --throttle <n>    CDP CPU throttling rate (default 4; 1 = off)
 *   --json <file>     write every run and the medians here
 *   --full            every page with every input (the standard set leaves some #/perf ones out)
 *   --only <regex>    scenarios whose name matches (e.g. 'collection/table', ':fling$', 'load')
 *   --skip-load       no first-load scenarios
 *   --trace <regex>   one extra traced run of the matching scroll scenarios (not in the medians):
 *                     a CPU profile (where the time goes), the trace's layout and style causes and
 *                     dropped frames, and a screenshot check of blank space (ground truth)
 *   --trace-dir <dir> keep each traced run's trace JSON there (open it in DevTools' Performance panel)
 *   --label <text>    a name for this run in the JSON (e.g. the branch)
 *   --compare a b     print the change from JSON a to JSON b, metric by metric, and exit
 */
import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// ---------------------------------------------------------------------------------------------
// Arguments

const argv = process.argv.slice(2)
const flag = (name, def) => {
	const i = argv.indexOf(`--${name}`)
	return i < 0 ? def : argv[i + 1]
}
const has = (name) => argv.includes(`--${name}`)


const PORT = Number(flag('port', 5611))
const RUNS = Number(flag('runs', 3))
const THROTTLE = Number(flag('throttle', 4))
const JSON_OUT = flag('json', null)
const ONLY = flag('only', null) ? new RegExp(flag('only')) : null
const TRACE = flag('trace', null) ? new RegExp(flag('trace')) : null
const LABEL = flag('label', `port ${PORT}`)
const TRACE_DIR = flag('trace-dir', null)
const BASE = `http://localhost:${PORT}/`
const VIEWPORT = { width: 1280, height: 800 }

// ---------------------------------------------------------------------------------------------
// What gets measured

/**
 * Pages: the Collection's five starter views, and #/perf's made-up rows. The Collection's row ids
 * are the museum's object ids, which don't say where a row sits, so its views have no `ordinal` and
 * skip the counter check (`cErr`); the #/perf pages keep it.
 */
const PAGES = [
	{ id: 'collection/table', url: '#/collection', tab: 'All artworks', ordinal: null },
	{ id: 'collection/gallery', url: '#/collection', tab: 'Gallery', ordinal: null },
	{ id: 'collection/list-grouped', url: '#/collection', tab: 'By century', ordinal: null },
	{ id: 'collection/board', url: '#/collection', tab: 'Largest by department', ordinal: null },
	// Favorites is seeded with every third artwork (see FAVORITES).
	{ id: 'collection/favorites', url: '#/collection', tab: 'Favorites', ordinal: null },
	...['table', 'list', 'gallery', 'board'].map((k) => ({ id: `perf1k/${k}`, url: `#/perf?rows=1000&kind=${k}`, ordinal: k === 'board' ? null : (id) => Number(id.slice(1)) })),
	...['table', 'list'].map((k) => ({ id: `perf10k/${k}`, url: `#/perf?rows=10000&kind=${k}`, ordinal: (id) => Number(id.slice(1)) })),
]

/** Inputs. Wheel gestures go through Input.synthesizeScrollGesture, so the compositor scrolls. */
const INPUTS = [
	{ id: 'slow', speed: 1000, seconds: 2 },
	{ id: 'fast', speed: 8000, seconds: 2 },
	{ id: 'fling', speed: 40000, seconds: 1.5 },
	{ id: 'thumb', drag: true, seconds: 1.5 },
]

/**
 * The standard set, sized so a run takes about 10 minutes: every Collection view with every input, and
 * the #/perf pages with the inputs that tell them apart. `--full` runs every page with every input.
 */
// A board's columns have no thumb to drag (their scrollbars are thin overlays), so boards skip `thumb`.
const STANDARD = /^collection\/|^perf1k\/.*:fling$|^perf10k\/.*:(fling|thumb)$/

/** First-load scenarios. */
const LOADS = [
	{ id: 'load/collection', url: '#/collection' },
	{ id: 'load/perf1k-table', url: '#/perf?rows=1000&kind=table' },
]

/**
 * Every third artwork is a favorite, so the Favorites view has a third of the rows. Read from the
 * dev server's museum data (scripts/museum.mjs) when the run starts.
 */
let FAVORITES = []
async function loadFavorites() {
	const res = await fetch(`${BASE}__catalog/museum/artworks.json`)
	if (!res.ok) throw new Error(`No museum data at ${BASE} (${res.status}): see apps/catalog/scripts/museum/fetch.mjs`)
	FAVORITES = (await res.json()).rows.map((r) => r.id).filter((_, i) => i % 3 === 2)
}

/** What a drawn item is: rows, cards, gallery lines, group headings. */
const ITEM = '[role=row], [data-row-id], [data-group-head]'

// ---------------------------------------------------------------------------------------------
// In the page

/** Runs before the page's own code: clears storage once, counts nodes and long tasks, and holds the sampler. */
export function pageInit({ favorites, ITEM }) {
	try {
		if (!sessionStorage.getItem('__bench')) {
			sessionStorage.setItem('__bench', '1')
			localStorage.clear()
			if (favorites) localStorage.setItem('parasol-catalog:museum-favorites', JSON.stringify(favorites))
		}
	} catch {}
	const raf = window.requestAnimationFrame.bind(window)
	const B = (window.__bench = { added: 0, lastMut: 0, longtasks: [], firstRow: null, firstRowPainted: null })
	const afterFrame = (fn) => {
		const ch = new MessageChannel()
		ch.port1.onmessage = fn
		raf(() => ch.port2.postMessage(0))
	}
	new MutationObserver((recs) => {
		for (const r of recs) for (const n of r.addedNodes) if (n.nodeType === 1) B.added += 1 + n.getElementsByTagName('*').length
		B.lastMut = performance.now()
		if (B.firstRow === null && document.querySelector('[data-row-id]')) {
			B.firstRow = performance.now()
			afterFrame(() => (B.firstRowPainted = performance.now()))
		}
	}).observe(document, { subtree: true, childList: true })
	try {
		new PerformanceObserver((l) => {
			for (const e of l.getEntries()) B.longtasks.push([e.startTime, e.duration])
		}).observe({ type: 'longtask', buffered: true })
	} catch {}

	/** Picks the scroller: the tallest scrolling element that holds rows. */
	B.pickScroller = () => {
		let best = null
		for (const el of document.querySelectorAll('*')) {
			const cs = getComputedStyle(el)
			if (cs.overflowY !== 'auto' && cs.overflowY !== 'scroll') continue
			if (el.scrollHeight <= el.clientHeight + 5 || !el.querySelector('[data-row-id]')) continue
			if (!best || el.scrollHeight > best.scrollHeight) best = el
		}
		if (!best) return null
		// A board's tallest column can be off to the side: bring it into view first.
		best.scrollIntoView({ block: 'nearest', inline: 'nearest' })
		best.setAttribute('data-bench-scroller', '')
		const r = best.getBoundingClientRect()
		return { x: r.x, y: r.y, w: r.width, h: r.height, clientW: best.clientWidth, clientH: best.clientHeight, barW: best.offsetWidth - best.clientWidth - best.clientLeft * 2, barH: best.offsetHeight - best.clientHeight - best.clientTop * 2, clientTop: best.clientTop, scrollH: best.scrollHeight, cls: String(best.className).split(' ')[0] }
	}

	/** Geometry at rest: what is sticky at the top and bottom, and the widest gap between items. */
	B.calibrate = () => {
		const sc = document.querySelector('[data-bench-scroller]')
		const r = sc.getBoundingClientRect()
		const top = r.top + sc.clientTop
		const bottom = top + sc.clientHeight
		let insetTop = 0
		let insetBot = 0
		for (const el of sc.querySelectorAll('*')) {
			if (getComputedStyle(el).position !== 'sticky') continue
			const b = el.getBoundingClientRect()
			if (b.height <= 0 || b.height > sc.clientHeight / 3) continue
			if (Math.abs(b.top - top) < 2 && !el.closest('[data-row-id]')) insetTop = Math.max(insetTop, b.bottom - top)
			if (Math.abs(b.bottom - bottom) < 2) insetBot = Math.max(insetBot, bottom - b.top)
		}
		const iv = B.intervals(sc)
		const st = sc.scrollTop
		let gap = 0
		for (let i = 1; i < iv.length; i++) {
			const a = Math.max(iv[i - 1][1], st + insetTop)
			const b = Math.min(iv[i][0], st + sc.clientHeight - insetBot)
			if (b > a) gap = Math.max(gap, b - a)
		}
		const last = iv.length ? iv[iv.length - 1][1] : 0
		const hs = [...sc.querySelectorAll('[data-row-id]')].map((e) => e.getBoundingClientRect().height).filter((h) => h > 0).sort((a, b) => a - b)
		return {
			rowH: hs[hs.length >> 1] ?? 0, insetTop, insetBot, gap, st, first: iv.length ? iv[0][0] : 0, tail: sc.scrollHeight - last, atEnd: st >= sc.scrollHeight - sc.clientHeight - 1 }
	}

	/** The drawn items' vertical extents in the scroller's content, merged. */
	B.intervals = (sc) => {
		const r = sc.getBoundingClientRect()
		const off = sc.scrollTop - r.top - sc.clientTop
		const list = []
		for (const el of sc.querySelectorAll(ITEM)) {
			const b = el.getBoundingClientRect()
			if (b.height > 0) list.push([b.top + off, b.bottom + off])
		}
		list.sort((a, b) => a[0] - b[0])
		const out = []
		for (const [a, b] of list) {
			const l = out[out.length - 1]
			if (l && a <= l[1] + 0.5) l[1] = Math.max(l[1], b)
			else out.push([Math.round(a * 10) / 10, Math.round(b * 10) / 10])
		}
		return out
	}

	/**
	 * Starts sampling. Every animation frame records its time; with `observe`, a task queued from the
	 * frame's rAF runs after that frame's rendering and reads what it committed (rows, scroll height,
	 * the counter), so it reads a laid-out page and adds no layout of its own.
	 */
	B.start = (observe) => {
		const sc = document.querySelector('[data-bench-scroller]')
		const S = (B.s = { frames: [], selfMs: 0, added0: B.added, t0: performance.mark('bench:start').startTime, on: true })
		const ch = new MessageChannel()
		let ts = 0
		ch.port1.onmessage = () => {
			const t0 = performance.now()
			const pop = document.querySelector('[data-testid=scroll-popout]')
			const at = pop?.querySelector('.dv-scroll-pop-at')?.textContent
			const f = { raf: ts, t: t0, st: sc.scrollTop, sh: sc.scrollHeight, ch: sc.clientHeight, iv: B.intervals(sc) }
			if (pop) {
				f.pop = at ? Number(at.split(' of ')[0].replace(/[^0-9]/g, '')) : null
				f.popShown = pop.classList.contains('shown')
				f.popTop = parseFloat(pop.style.top)
			}
			// The row at the top of what's visible (first row whose middle is below the sticky header).
			const line = sc.getBoundingClientRect().top + sc.clientTop + (B.insetTop || 0)
			let top = null
			for (const el of sc.querySelectorAll('[data-row-id]')) {
				const b = el.getBoundingClientRect()
				if (b.height > 0 && (b.top + b.bottom) / 2 > line && (!top || b.top < top.y)) top = { y: b.top, id: el.dataset.rowId }
			}
			f.topId = top?.id ?? null
			S.frames.push(f)
			S.selfMs += performance.now() - t0
		}
		const tick = (t) => {
			if (!S.on) return
			raf(tick)
			if (observe) {
				ts = t
				ch.port2.postMessage(0)
			} else S.frames.push({ raf: t })
		}
		raf(tick)
	}
	B.stop = () => {
		const S = B.s
		S.on = false
		S.t1 = performance.now()
		const lt = B.longtasks.filter(([s]) => s >= S.t0 && s <= S.t1)
		return { origin: performance.timeOrigin, frames: S.frames, selfMs: S.selfMs, added: B.added - S.added0, longMs: lt.reduce((a, [, d]) => a + d, 0), longCount: lt.length, t0: S.t0, t1: S.t1 }
	}
	B.quietFor = () => performance.now() - Math.max(B.lastMut, ...B.longtasks.map(([s, d]) => s + d), 0)
}

// ---------------------------------------------------------------------------------------------
// Running a scenario

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function newPage(browser, { favorites }) {
	const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
	await ctx.addInitScript(pageInit, { favorites: favorites ? FAVORITES : null, ITEM })
	const page = await ctx.newPage()
	const cdp = await ctx.newCDPSession(page)
	await cdp.send('Performance.enable', { timeDomain: 'threadTicks' }).catch(() => cdp.send('Performance.enable'))
	return { ctx, page, cdp }
}

export async function metrics(cdp) {
	const { metrics } = await cdp.send('Performance.getMetrics')
	return Object.fromEntries(metrics.map((m) => [m.name, m.value]))
}

/** Waits until nothing has changed in the page for `ms` (no DOM changes, no long tasks). */
export async function settle(page, ms = 500, cap = 10000) {
	const end = Date.now() + cap
	while (Date.now() < end) {
		if ((await page.evaluate(() => window.__bench.quietFor())) >= ms) return
		await sleep(100)
	}
}

/** Opens a page and its view, and finds the scroller. */
async function open(browser, def) {
	const p = await newPage(browser, { favorites: def.url.startsWith('#/collection') })
	await p.page.goto(BASE + def.url)
	await p.page.waitForSelector('[data-row-id]', { timeout: 30000 })
	if (def.tab) {
		await p.page.getByRole('button', { name: def.tab, exact: true }).first().click()
		await sleep(300)
		await p.page.waitForSelector('[data-row-id]', { timeout: 15000 })
	}
	await settle(p.page)
	p.box = await p.page.evaluate(() => window.__bench.pickScroller())
	if (!p.box) throw new Error(`${def.id}: no scroller with rows`)
	return p
}

async function scrollScenario(browser, def, input, { trace = false } = {}) {
	const p = await open(browser, def)
	const { page, cdp, box } = p
	page.__benchName = `${def.id}:${input.id}`
	const cx = Math.round(box.x + Math.min(box.clientW, 900) / 2)
	const cy = Math.round(box.y + box.clientH / 2)
	await page.mouse.move(cx, cy)
	await settle(page, 300)
	const cal0 = await page.evaluate(() => window.__bench.calibrate())
	await page.evaluate((t) => (window.__bench.insetTop = t), cal0.insetTop)
	if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE })
	const extra = await startTrace(browser, page, cdp, trace)
	const m0 = await metrics(cdp)
	await page.evaluate(() => window.__bench.start(true))
	const g0 = Date.now()
	const range = box.scrollH - box.clientH
	let drag = null
	if (input.drag) drag = await dragThumb(cdp, box, input.seconds)
	else {
		const distance = Math.min(input.speed * input.seconds, range)
		await cdp.send('Input.synthesizeScrollGesture', { x: cx, y: cy, yDistance: -distance, speed: input.speed, gestureSourceType: 'mouse', preventFling: true })
	}
	const gestureMs = Date.now() - g0
	// Keep sampling while rows catch up after the input stops.
	await sleep(400 * Math.max(1, THROTTLE / 2))
	const s = await page.evaluate(() => window.__bench.stop())
	const m1 = await metrics(cdp)
	const traced = await stopTrace(browser, page, cdp, extra)
	if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
	// Calibrate where the gesture left the list (sticky parts, gaps at rest, the tail at the end).
	await settle(page, 500)
	const cal1 = await page.evaluate(() => window.__bench.calibrate())
	await page.evaluate((y) => (document.querySelector('[data-bench-scroller]').scrollTop = y), 1e9)
	await settle(page, 500)
	const cal2 = await page.evaluate(() => window.__bench.calibrate())
	await p.ctx.close()
	const cal = { insetTop: Math.max(cal0.insetTop, cal1.insetTop), insetBot: Math.max(cal0.insetBot, cal1.insetBot), gap: Math.max(cal0.gap, cal1.gap, cal2.gap), first: cal0.first, tail: cal2.tail }
	cal.rowH = cal0.rowH
	const out = analyze(s, m0, m1, cal, box, def)
	Object.assign(out, onScreen(traced.events, s, cal, box, drag))
	out.gestureMs = gestureMs
	out.scroller = box.cls
	if (trace) {
		out.trace = { profile: traced.profile, timeline: timelineSummary(traced.events) }
		if (TRACE_DIR) saveShots(traced.events, s, out, `${def.id}:${input.id}`)
	}
	return out
}

/** Drags the scrollbar's thumb from the top of its track to the bottom, as a person would. */
export async function dragThumb(cdp, box, seconds) {
	if (box.barW < 4) throw new Error('no classic scrollbar to drag (overlay scrollbars?)')
	const x = Math.round(box.x + box.clientW + box.barW / 2)
	const track = box.clientH
	const thumb = Math.max(18, (box.clientH * box.clientH) / box.scrollH)
	const y0 = box.y + box.clientTop + thumb / 2
	const y1 = box.y + box.clientTop + track - thumb / 2 + 2
	const mouse = (type, y, extra = {}) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra })
	await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: y0 })
	await mouse('mousePressed', y0)
	// Moves go out on time and aren't awaited one by one: a person's pointer doesn't wait for the page,
	// and Chrome coalesces the moves a busy page hasn't taken yet.
	const moves = []
	const sent = []
	const steps = Math.round(seconds * 60)
	const t0 = Date.now()
	for (let i = 1; i <= steps; i++) {
		const due = t0 + (seconds * 1000 * i) / steps
		const wait = due - Date.now()
		if (wait > 0) await sleep(wait)
		const y = y0 + ((y1 - y0) * i) / steps
		moves.push([Date.now(), y])
		sent.push(mouse('mouseMoved', y).catch(() => {}))
	}
	await Promise.all(sent)
	await mouse('mouseReleased', y1)
	return { moves, y0, thumb }
}

// ---------------------------------------------------------------------------------------------
// Numbers from the samples

const VSYNC = 1000 / 60
export const pct = (xs, p) => {
	if (!xs.length) return null
	const s = [...xs].sort((a, b) => a - b)
	return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]
}
export const med = (xs) => pct(xs, 50)
export const r1 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10)

/** The longest stretch of [lo, hi] that no interval covers. */
export function widestGap(iv, lo, hi) {
	let at = lo
	let worst = 0
	for (const [a, b] of iv) {
		if (b <= at) continue
		if (a >= hi) break
		if (a > at) worst = Math.max(worst, a - at)
		at = Math.max(at, b)
	}
	if (hi > at) worst = Math.max(worst, hi - at)
	return worst
}

export function analyze(s, m0, m1, cal, box, def) {
	const F = s.frames
	// Frames while the list moves: from the first scroll change to 100ms after the last one.
	let first = F.findIndex((f, i) => i > 0 && f.st !== F[0].st)
	let last = F.length - 1
	while (last > 0 && F[last].st === F[last - 1].st) last--
	if (first < 0) first = 0
	const moving = F.slice(Math.max(0, first - 1), Math.min(F.length, last + 2))
	const deltas = []
	for (let i = 1; i < moving.length; i++) deltas.push(moving[i].raf - moving[i - 1].raf)
	const dropped = deltas.reduce((a, d) => a + Math.max(0, Math.round(d / VSYNC) - 1), 0)
	const duration = moving.length > 1 ? moving[moving.length - 1].raf - moving[0].raf : 0

	// Blank space: for each committed frame, the widest stretch of the visible part of the list that
	// no item covers, beyond the widest gap the list has at rest. `ahead` looks at the same committed
	// rows from the next frame's scroll position, which is where the compositor had already scrolled
	// to while the main thread worked on the next frame.
	const allow = cal.gap + 2
	const blank = (f, st) => {
		const lo = Math.max(st + cal.insetTop, cal.first)
		const hi = Math.min(st + f.ch - cal.insetBot, f.sh - cal.tail)
		if (hi - lo < 1) return 0
		const g = widestGap(f.iv, lo, hi)
		return g > allow ? g : 0
	}
	const b = [],
		ba = []
	for (let i = 0; i < F.length; i++) {
		b.push(blank(F[i], F[i].st))
		ba.push(blank(F[i], Math.max(F[i].st, F[i + 1]?.st ?? F[i].st)))
	}
	const share = (xs) => (xs.length ? (100 * xs.filter((x) => x > 0).length) / xs.length : 0)

	// The scrollbar: every change in scroll height moves the thumb, and the thumb should only go down.
	let shChanges = 0,
		shVar = 0,
		back = 0,
		backPx = 0,
		stBack = 0
	const thumbAt = (f) => {
		const range = f.sh - f.ch
		const len = Math.max(18, (f.ch * f.ch) / f.sh)
		return range > 0 ? (f.st / range) * (f.ch - len) : 0
	}
	const steps = []
	for (let i = 1; i < F.length; i++) {
		if (F[i].sh !== F[i - 1].sh) {
			shChanges++
			shVar += Math.abs(F[i].sh - F[i - 1].sh)
		}
		const d = thumbAt(F[i]) - thumbAt(F[i - 1])
		if (d < -0.5) {
			back++
			backPx += -d
		}
		if (F[i].st < F[i - 1].st - 0.5) stBack++
		if (F[i].st !== F[i - 1].st) steps.push(d)
	}
	// How unevenly the thumb moves: the share of moving frames where its step is off the median step by over 50%.
	const mStep = med(steps) ?? 0
	const uneven = steps.length && mStep > 0 ? (100 * steps.filter((d) => Math.abs(d - mStep) > 0.5 * mStep).length) / steps.length : null

	// The counter beside the thumb ("85 of 649"): how far it is from the row at the top, how often it lags.
	let counter = null
	if (def.ordinal && F.some((f) => 'pop' in f)) {
		const err = [],
			popOff = []
		let updates = 0,
			truthChanges = 0,
			stale = 0,
			prev = null
		for (let i = 0; i < F.length; i++) {
			const f = F[i]
			const truth = f.topId != null ? def.ordinal(f.topId) : null
			if (f.pop != null && truth != null) err.push(truth - f.pop)
			if (prev) {
				const tc = truth != null && prevTruth(prev) != null && truth !== prevTruth(prev)
				const pc = f.pop !== prev.pop
				if (pc) updates++
				if (tc) {
					truthChanges++
					if (!pc) stale++
				}
			}
			if (f.popTop != null && f.popShown) {
				const range = f.sh - f.ch
				const len = Math.max(24, (f.ch * f.ch) / f.sh)
				const want = box.y + box.clientTop + (range > 0 ? (f.st / range) * (f.ch - len) : 0) + len / 2
				popOff.push(Math.abs(f.popTop - want))
			}
			prev = f
		}
		function prevTruth(f) {
			return f.topId != null ? def.ordinal(f.topId) : null
		}
		const e0 = med(err) ?? 0
		counter = {
			updates,
			truthChanges,
			stalePct: truthChanges ? (100 * stale) / truthChanges : null,
			errMedian: e0,
			errP95: pct(err.map((e) => Math.abs(e - e0)), 95),
			errMax: err.length ? Math.max(...err.map(Math.abs)) : null,
			popOffP95: pct(popOff, 95),
		}
	}

	const d = (k) => (m1[k] ?? 0) - (m0[k] ?? 0)
	const st0 = F[0]?.st ?? 0
	const stEnd = F[F.length - 1]?.st ?? 0
	return {
		frames: deltas.length,
		frameP50: r1(med(deltas)),
		frameP95: r1(pct(deltas, 95)),
		frameMax: r1(deltas.length ? Math.max(...deltas) : null),
		droppedPct: r1(deltas.length ? (100 * dropped) / (deltas.length + dropped) : null),
		scriptMs: r1(d('ScriptDuration') * 1000 - s.selfMs),
		benchSelfMs: r1(s.selfMs),
		styleMs: r1(d('RecalcStyleDuration') * 1000),
		layoutMs: r1(d('LayoutDuration') * 1000),
		taskMs: r1(d('TaskDuration') * 1000),
		styleCount: d('RecalcStyleCount'),
		layoutCount: d('LayoutCount'),
		longTaskMs: r1(s.longMs),
		longTasks: s.longCount,
		nodesAdded: s.added,
		blankPct: r1(share(b)),
		blankMaxPx: r1(Math.max(0, ...b)),
		blankAheadPct: r1(share(ba)),
		blankAheadMaxPx: r1(Math.max(0, ...ba)),
		shChanges,
		shVarPx: r1(shVar),
		thumbBack: back,
		thumbBackPx: r1(backPx),
		thumbUnevenPct: r1(uneven),
		scrollBack: stBack,
		distance: r1(stEnd - st0),
		speed: r1(duration > 0 ? ((stEnd - st0) / duration) * 1000 : null),
		counter: counter && Object.fromEntries(Object.entries(counter).map(([k, v]) => [k, r1(v)])),
		allowPx: r1(allow),
		insetTop: r1(cal.insetTop),
	}
}

// ---------------------------------------------------------------------------------------------
// First load

async function loadScenario(browser, def) {
	const p = await newPage(browser, { favorites: def.url.startsWith('#/collection') })
	const { page, cdp } = p
	await cdp.send('Network.enable')
	const net = { requests: 0, jsBytes: 0, bytes: 0, types: new Map() }
	cdp.on('Network.requestWillBeSent', () => net.requests++)
	cdp.on('Network.responseReceived', (e) => net.types.set(e.requestId, e.type))
	cdp.on('Network.loadingFinished', (e) => {
		net.bytes += e.encodedDataLength
		if (net.types.get(e.requestId) === 'Script') net.jsBytes += e.encodedDataLength
	})
	if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE })
	await page.goto(BASE + def.url)
	await page.waitForSelector('[data-row-id]', { timeout: 60000 })
	await page.waitForFunction(() => window.__bench.firstRowPainted != null, null, { timeout: 30000 })
	// Idle: no DOM changes, long tasks or network for a second.
	const end = Date.now() + 30000
	while (Date.now() < end) {
		const quiet = await page.evaluate(() => {
			const res = performance.getEntriesByType('resource')
			const lastRes = Math.max(0, ...res.map((r) => r.responseEnd))
			return performance.now() - Math.max(lastRes, window.__bench.lastMut, ...window.__bench.longtasks.map(([s, d]) => s + d))
		})
		if (quiet >= 1000) break
		await sleep(200)
	}
	const r = await page.evaluate(() => {
		const B = window.__bench
		const res = performance.getEntriesByType('resource')
		const lastRes = Math.max(0, ...res.map((x) => x.responseEnd))
		return {
			firstRowMs: B.firstRowPainted,
			idleMs: Math.max(lastRes, B.lastMut, ...B.longtasks.map(([s, d]) => s + d)),
			domNodes: document.getElementsByTagName('*').length,
			longTaskMs: B.longtasks.reduce((a, [, d]) => a + d, 0),
			longTasks: B.longtasks.length,
		}
	})
	const m = await metrics(cdp)
	await p.ctx.close()
	return {
		firstRowMs: r1(r.firstRowMs),
		idleMs: r1(r.idleMs),
		requests: net.requests,
		jsKB: r1(net.jsBytes / 1024),
		totalKB: r1(net.bytes / 1024),
		domNodes: r.domNodes,
		scriptMs: r1(m.ScriptDuration * 1000),
		styleMs: r1(m.RecalcStyleDuration * 1000),
		layoutMs: r1(m.LayoutDuration * 1000),
		styleCount: m.RecalcStyleCount,
		layoutCount: m.LayoutCount,
		longTaskMs: r1(r.longTaskMs),
		longTasks: r.longTasks,
	}
}

// ---------------------------------------------------------------------------------------------
// Traced runs: where the time goes, and a screenshot check of blank space

/** Every scroll run keeps a light trace: Chrome's own record of the frames it presented and the scroll each one showed. */
const LIGHT_CATS = ['benchmark', 'blink.user_timing']
/** A --trace run adds the main thread's work, with the JS stacks behind forced layouts, and screenshots. */
const HEAVY_CATS = [...LIGHT_CATS, 'devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'disabled-by-default-devtools.timeline.stack', 'disabled-by-default-devtools.screenshot', 'disabled-by-default-devtools.timeline.invalidationTracking', 'toplevel']

export async function startTrace(browser, page, cdp, heavy) {
	await browser.startTracing(page, { categories: heavy ? HEAVY_CATS : LIGHT_CATS })
	if (heavy) {
		await cdp.send('Profiler.enable')
		await cdp.send('Profiler.setSamplingInterval', { interval: 200 })
		await cdp.send('Profiler.start')
	}
	return { heavy }
}

export async function stopTrace(browser, page, cdp, extra) {
	const profile = extra.heavy ? (await cdp.send('Profiler.stop')).profile : null
	const buf = await browser.stopTracing()
	if (extra.heavy && TRACE_DIR) writeFileSync(`${TRACE_DIR}/${page.__benchName.replace(/[/:]/g, '_')}.json`, buf)
	return { events: JSON.parse(buf.toString()).traceEvents ?? [], profile: profile && profileSummary(profile) }
}

/**
 * What reached the screen. The compositor scrolls on its own thread and shows the rows the main
 * thread last committed at its own, newer scroll position. Chrome's ScrollJankV4 trace events give
 * the scroll each presented frame applied, so their running sum is where the screen was; the
 * sampler's frames say what was committed by then. From the two: the blank space on the screen, and
 * how far the main thread's content (the counter, the rows it drew) trails what is shown.
 * PipelineReporter says, per frame, whether the main thread's update made it (PRESENTED_ALL) or the
 * compositor showed old main-thread content (PRESENTED_PARTIAL), or the frame was dropped.
 */
export function onScreen(events, s, cal, box, drag) {
	const mark = events.find((e) => e.name === 'bench:start')
	if (!mark) return { screen: null }
	const toPage = (ts) => s.t0 + (ts - mark.ts) / 1000
	const F = s.frames
	const pid = events.find((e) => e.name === 'ScrollJankV4')?.pid ?? mark.pid
	const sj = events
		.filter((e) => e.name === 'ScrollJankV4' && e.ph === 'b' && e.args?.scroll_jank_v4?.updates)
		.map((e) => ({ t: toPage(e.ts), d: Object.values(e.args.scroll_jank_v4.updates).reduce((a, u) => a + Math.abs(u?.total_raw_delta_pixels ?? 0), 0), janky: !!e.args.scroll_jank_v4.is_janky }))
		.filter((e) => e.t >= s.t0 && e.t <= s.t1)
		.sort((a, b) => a.t - b.t)
	// A thumb drag has no wheel deltas: the screen is where the pointer put the thumb, at each frame Chrome presented.
	let shots = sj
	if (drag) {
		const mv = drag.moves.map(([d, y]) => [d - s.origin, y])
		const end = mv[mv.length - 1][0] + 300
		shots = events
			.filter((e) => e.name === 'PipelineReporter' && e.ph === 'b' && e.pid === mark.pid && /PRESENTED/.test(e.args?.frame_reporter?.state ?? ''))
			.map((e) => ({ t: toPage(e.ts) }))
			.filter((e) => e.t >= mv[0][0] && e.t <= end)
			.sort((a, b) => a.t - b.t)
		for (const e of shots) {
			let y = drag.y0
			for (const [t, my] of mv) if (t <= e.t) y = my
			e.y = y
		}
	}
	const allow = cal.gap + 2
	const blanks = []
	const lags = []
	let at = F[0]?.st ?? 0
	let j = 0
	for (const e of shots) {
		while (j + 1 < F.length && F[j + 1].t <= e.t) j++
		const f = F[j]
		if (!f) continue
		const range = f.sh - f.ch
		const len = Math.max(18, (f.ch * f.ch) / f.sh)
		at = drag ? Math.max(0, Math.min(range, ((e.y - drag.y0) * range) / (f.ch - len))) : Math.min(at + e.d, range)
		const lo = Math.max(at + cal.insetTop, cal.first)
		const hi = Math.min(at + f.ch - cal.insetBot, f.sh - cal.tail)
		const g = hi - lo >= 1 ? widestGap(f.iv, lo, hi) : 0
		blanks.push(g > allow ? g : 0)
		lags.push(Math.max(0, at - f.st))
	}
	const pr = events.filter((e) => e.name === 'PipelineReporter' && e.ph === 'b' && e.pid === pid && e.args?.frame_reporter)
	const inWin = pr.filter((e) => {
		const t = toPage(e.ts)
		return t >= s.t0 && t <= s.t1 && e.args.frame_reporter.scroll_state !== 'SCROLL_NONE'
	})
	const n = (st) => inWin.filter((e) => e.args.frame_reporter.state === st).length
	const shown = n('STATE_PRESENTED_ALL') + n('STATE_PRESENTED_PARTIAL')
	const rowH = cal.rowH || 1
	return {
		screenFrames: shots.length,
		screenBlankPct: r1(shots.length ? (100 * blanks.filter((b) => b > 0).length) / shots.length : null),
		screenBlankMaxPx: r1(Math.max(0, ...blanks)),
		// How far the committed content (and the counter) trails the screen, in px and rows.
		screenLagP50: r1(med(lags)),
		screenLagP95: r1(pct(lags, 95)),
		screenLagRowsP95: r1((pct(lags, 95) ?? 0) / rowH),
		// Of the frames shown while scrolling, the share where the main thread's update didn't make it.
		mainStalePct: r1(shown ? (100 * n('STATE_PRESENTED_PARTIAL')) / shown : null),
		compDropped: n('STATE_DROPPED'),
		checkerboard: inWin.filter((e) => e.args.frame_reporter.has_missing_content).length,
		scrollJanky: sj.filter((e) => e.janky).length,
		rowH: r1(rowH),
	}
}

/** Saves a few presented frames (trace screenshots) beside the trace, to check the numbers by eye. */
function saveShots(events, s, out, name) {
	const mark = events.find((e) => e.name === 'bench:start')
	const shots = events.filter((e) => e.name === 'Screenshot' && e.args?.snapshot)
	if (!mark || !shots.length) return
	const pick = [0.15, 0.35, 0.55, 0.75].map((q) => shots[Math.floor(q * shots.length)])
	pick.forEach((e, i) => {
		const t = s.t0 + (e.ts - mark.ts) / 1000
		const f = [...s.frames].reverse().find((f) => f.t <= t)
		writeFileSync(`${TRACE_DIR}/${name.replace(/[/:]/g, '_')}-${i}-st${Math.round(f?.st ?? 0)}-pop${f?.pop ?? 'none'}.jpg`, Buffer.from(e.args.snapshot, 'base64'))
	})
}

/** The CPU profile as self time per function (with its main callers) and per file. */
export function profileSummary(profile) {
	const byId = new Map(profile.nodes.map((n) => [n.id, n]))
	const parent = new Map()
	for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
	const self = new Map()
	const dt = profile.timeDeltas
	for (let i = 0; i < profile.samples.length; i++) self.set(profile.samples[i], (self.get(profile.samples[i]) ?? 0) + (dt[i] ?? 0))
	const short = (url) => url.replace(/^https?:\/\/[^/]+\//, '').replace(/\?.*$/, '').replace(/^@fs\/.*?\/(packages|node_modules|apps)\//, '$1/').replace(/^node_modules\/\.vite\/deps\//, 'deps/')
	const keyOf = (n) => {
		const cf = n.callFrame
		return `${cf.functionName || '(anonymous)'} ${cf.url ? `${short(cf.url)}:${cf.lineNumber + 1}` : ''}`.trim()
	}
	const fn = new Map()
	const callers = new Map()
	const file = new Map()
	let total = 0
	for (const [id, us] of self) {
		const n = byId.get(id)
		const cf = n.callFrame
		if (cf.functionName === '(idle)' || cf.functionName === '(program)') continue
		total += us
		const k = keyOf(n)
		fn.set(k, (fn.get(k) ?? 0) + us)
		// The nearest caller that is someone else (getters and natives call themselves through wrappers).
		let p = parent.get(id)
		while (p !== undefined && keyOf(byId.get(p)) === k) p = parent.get(p)
		const ck = p !== undefined ? keyOf(byId.get(p)) : '(root)'
		const cm = callers.get(k) ?? new Map()
		cm.set(ck, (cm.get(ck) ?? 0) + us)
		callers.set(k, cm)
		const f = cf.url ? short(cf.url) : cf.functionName
		file.set(f, (file.get(f) ?? 0) + us)
	}
	const top = (m, n) =>
		[...m]
			.sort((a, b) => b[1] - a[1])
			.slice(0, n)
			.map(([k, us]) => ({ name: k, ms: r1(us / 1000), share: r1((100 * us) / total) }))
	const functions = top(fn, 30).map((f) => ({ ...f, callers: top(callers.get(f.name), 3) }))
	return { totalMs: r1(total / 1000), functions, files: top(file, 15) }
}

/** From the trace: main-thread time by kind, forced layouts and their callers, style recalcs. */
export function timelineSummary(events) {
	const main = events.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain' && events.some((x) => x.pid === e.pid && x.name === 'Layout'))
	const on = main ? events.filter((e) => e.pid === main.pid && e.tid === main.tid) : []
	const kinds = new Map()
	const add = (k, ms) => kinds.set(k, (kinds.get(k) ?? 0) + ms)
	const layoutBy = new Map()
	const styleBy = new Map()
	let layouts = 0,
		forced = 0,
		forcedMs = 0,
		styleEls = 0,
		styles = 0
	const top = (st) => {
		const f = st?.[0]
		return f ? `${f.functionName || '(anonymous)'} ${String(f.url).replace(/^https?:\/\/[^/]+\//, '').replace(/\?.*$/, '').replace(/^@fs\/.*?\/(packages|apps)\//, '$1/')}:${f.lineNumber}` : '(rendering)'
	}
	for (const e of on) {
		if (e.ph !== 'X') continue
		const ms = (e.dur ?? 0) / 1000
		if (e.name === 'Layout') {
			layouts++
			const st = e.args?.beginData?.stackTrace
			if (st?.length) {
				forced++
				forcedMs += ms
			}
			const k = top(st)
			const v = layoutBy.get(k) ?? [0, 0]
			layoutBy.set(k, [v[0] + ms, v[1] + 1])
			add('Layout', ms)
		} else if (e.name === 'UpdateLayoutTree') {
			styles++
			styleEls += e.args?.elementCount ?? 0
			const k = top(e.args?.beginData?.stackTrace)
			const v = styleBy.get(k) ?? [0, 0, 0]
			styleBy.set(k, [v[0] + ms, v[1] + 1, v[2] + (e.args?.elementCount ?? 0)])
			add('Recalculate style', ms)
		} else if (['FunctionCall', 'EvaluateScript', 'TimerFire', 'FireAnimationFrame', 'EventDispatch', 'RunMicrotasks', 'ResizeObserver', 'HitTest', 'Paint', 'PrePaint', 'Layerize', 'Commit', 'ParseHTML', 'MajorGC', 'MinorGC'].includes(e.name)) add(e.name, ms)
	}
	// Why elements needed their style recalculated (the invalidation tracking events).
	const why = new Map()
	for (const e of on) {
		if (e.name !== 'StyleRecalcInvalidationTracking' && e.name !== 'StyleInvalidatorInvalidationTracking') continue
		const d = e.args?.data ?? {}
		const sel = d.selectors?.map((x) => x.selector ?? x).join(', ') ?? d.changedClass ?? d.changedAttribute ?? d.changedPseudo ?? d.changedId ?? ''
		const k = `${d.reason ?? e.name} ${d.nodeName ?? ''} ${sel}`.replace(/\s+/g, ' ').trim().slice(0, 160)
		why.set(k, (why.get(k) ?? 0) + 1)
	}
	const sorted = (m, n) =>
		[...m]
			.sort((a, b) => b[1][0] - a[1][0])
			.slice(0, n)
			.map(([k, v]) => ({ at: k, ms: r1(v[0]), count: v[1], ...(v.length > 2 ? { elements: v[2] } : {}) }))
	return {
		byKind: Object.fromEntries([...kinds].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, r1(v)])),
		layouts,
		forcedLayouts: forced,
		forcedLayoutMs: r1(forcedMs),
		layoutCauses: sorted(layoutBy, 10),
		styleRecalcs: styles,
		styleElements: styleEls,
		styleCauses: sorted(styleBy, 10),
		invalidations: [...why].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, n]) => ({ why: k, count: n })),
	}
}

// ---------------------------------------------------------------------------------------------
// Medians and the table

export function medians(runs) {
	const out = {}
	const keys = new Set(runs.flatMap((r) => Object.keys(r)))
	for (const k of keys) {
		const vs = runs.map((r) => r[k])
		if (vs.every((v) => typeof v === 'number' || v == null)) {
			const nums = vs.filter((v) => typeof v === 'number')
			out[k] = nums.length ? r1(med(nums)) : null
		} else if (vs.every((v) => v == null || (typeof v === 'object' && !Array.isArray(v)))) {
			const objs = vs.filter(Boolean)
			if (objs.length && k !== 'trace') out[k] = medians(objs)
		} else out[k] = vs[0]
	}
	return out
}

const fmt = (v, w) => String(v ?? '–').padStart(w)

function printScroll(name, m) {
	const c = m.counter
	console.log(
		[
			name.padEnd(30),
			fmt(m.frameP50, 5),
			fmt(m.frameP95, 6),
			fmt(m.droppedPct, 5),
			fmt(m.scriptMs, 7),
			fmt(m.styleMs, 6),
			fmt(m.layoutMs, 6),
			fmt(m.layoutCount, 5),
			fmt(m.longTaskMs, 7),
			fmt(m.nodesAdded, 7),
			fmt(m.screenBlankPct, 6),
			fmt(m.screenBlankMaxPx, 6),
			fmt(m.blankPct, 5),
			fmt(m.screenLagRowsP95, 6),
			fmt(m.mainStalePct, 5),
			fmt(m.shChanges, 4),
			fmt(m.shVarPx, 7),
			fmt(m.thumbBack, 4),
			fmt(c?.errMedian, 4),
			fmt(m.speed, 6),
		].join(' '),
	)
}
const SCROLL_HEAD = ['scenario'.padEnd(30), 'fr50', ' fr95', 'drop%', ' script', ' style', 'layout', ' lay#', ' longtk', '  nodes', 'scrBl%', 'scrBlPx', 'dom%', 'lagRow', 'stal%', 'sh#', ' shVar', 'back', 'cErr', ' px/s'].join(' ')

// ---------------------------------------------------------------------------------------------
// Compare two JSON files

export function compare(a, b) {
	console.log(`Change from ${a.meta?.label} (${a.meta?.date}) to ${b.meta?.label} (${b.meta?.date}); ratio = b / a\n`)
	const KEYS = ['frameP95', 'droppedPct', 'scriptMs', 'styleMs', 'layoutMs', 'layoutCount', 'styleCount', 'longTaskMs', 'nodesAdded', 'screenBlankPct', 'screenBlankMaxPx', 'screenLagP95', 'mainStalePct', 'blankPct', 'shChanges', 'shVarPx', 'thumbBack', 'counter.errMedian']
	const LOADKEYS = ['firstRowMs', 'idleMs', 'requests', 'jsKB', 'domNodes', 'scriptMs', 'layoutCount', 'longTaskMs']
	const get = (o, k) => k.split('.').reduce((x, p) => x?.[p], o)
	const all = {}
	for (const [name, s] of Object.entries(b.scenarios ?? {})) {
		const o = a.scenarios?.[name]
		if (!o) continue
		const keys = name.startsWith('load/') ? LOADKEYS : KEYS
		const cells = []
		for (const k of keys) {
			const x = get(o.median, k)
			const y = get(s.median, k)
			if (x == null || y == null) continue
			const ratio = x === 0 ? (y === 0 ? 1 : Infinity) : y / x
			;(all[k] ??= []).push(ratio)
			if (x !== y) cells.push(`${k} ${x}→${y}${Number.isFinite(ratio) ? ` (${ratio.toFixed(2)}x)` : ''}`)
		}
		console.log(`${name.padEnd(30)} ${cells.join('  ') || 'same'}`)
	}
	console.log('\nPer metric over all scenarios: median ratio, and the median |change| (how much a metric moves):')
	for (const [k, rs] of Object.entries(all)) {
		const f = rs.filter(Number.isFinite)
		const dev = f.map((r) => Math.abs(r - 1))
		console.log(`  ${k.padEnd(18)} median ratio ${(med(f) ?? 0).toFixed(2)}   median |Δ| ${((med(dev) ?? 0) * 100).toFixed(0)}%   p90 |Δ| ${((pct(dev, 90) ?? 0) * 100).toFixed(0)}%   (${f.length} scenarios)`)
	}
}

// ---------------------------------------------------------------------------------------------
// Main. Run as a script only: other benches import the measuring
// parts above (pageInit, analyze, onScreen, dragThumb, metrics, settle, medians …).

async function main() {
	if (has('compare')) {
		const i = argv.indexOf('--compare')
		compare(JSON.parse(readFileSync(argv[i + 1], 'utf8')), JSON.parse(readFileSync(argv[i + 2], 'utf8')))
		return
	}

	if (PAGES.some((d) => d.url.startsWith('#/collection'))) await loadFavorites()
	const browser = await chromium.launch({ channel: 'chrome', headless: true, ignoreDefaultArgs: ['--hide-scrollbars'] })
	const version = browser.version()
	const scenarios = []
	for (const def of PAGES) for (const input of INPUTS) if ((has('full') || STANDARD.test(`${def.id}:${input.id}`)) && !(input.drag && def.id.endsWith('/board'))) scenarios.push({ name: `${def.id}:${input.id}`, def, input })
	const picked = scenarios.filter((s) => !ONLY || ONLY.test(s.name))
	const loads = has('skip-load') ? [] : LOADS.filter((l) => !ONLY || ONLY.test(l.id))
	console.log(`scroll-bench · ${BASE} · Chrome ${version} · throttle ${THROTTLE}x · ${RUNS} runs · ${picked.length} scroll scenarios, ${loads.length} loads`)

	const results = {}
	const t0 = Date.now()

	// Warm-up: every page once (the dev server compiles modules on first request), thrown away.
	for (const def of PAGES.filter((d) => picked.some((s) => s.def === d))) {
		try {
			const p = await open(browser, def)
			await p.ctx.close()
		} catch (e) {
			console.log(`warm-up ${def.id}: ${e.message}`)
		}
	}
	for (const l of loads) await loadScenario(browser, l).catch(() => {})

	for (let run = 0; run < RUNS; run++) {
		for (const s of picked) {
			try {
				const r = await scrollScenario(browser, s.def, s.input)
				;(results[s.name] ??= { runs: [] }).runs.push(r)
			} catch (e) {
				console.log(`${s.name} run ${run + 1}: ${e.message.split('\n')[0]}`)
			}
		}
		for (const l of loads) {
			try {
				;(results[l.id] ??= { runs: [] }).runs.push(await loadScenario(browser, l))
			} catch (e) {
				console.log(`${l.id} run ${run + 1}: ${e.message.split('\n')[0]}`)
			}
		}
		console.log(`run ${run + 1}/${RUNS} done (${Math.round((Date.now() - t0) / 1000)}s)`)
	}

	for (const r of Object.values(results)) r.median = medians(r.runs)

	if (TRACE) {
		for (const s of scenarios.filter((s) => TRACE.test(s.name))) {
			try {
				const r = await scrollScenario(browser, s.def, s.input, { trace: true })
				const { trace, ...run } = r
				;(results[s.name] ??= { runs: [] }).trace = { ...trace, run }
			} catch (e) {
				console.log(`trace ${s.name}: ${e.message.split('\n')[0]}`)
			}
		}
	}
	await browser.close()

	console.log('\nScroll (medians; ms are main-thread ms under throttling; blank/ahead = DOM check, see README)')
	console.log(SCROLL_HEAD)
	for (const s of picked) if (results[s.name]?.median) printScroll(s.name, results[s.name].median)
	if (loads.length) {
		console.log('\nFirst load (medians)')
		console.log(['scenario'.padEnd(22), 'firstRow', '  idle', 'reqs', '  jsKB', ' nodes', ' script', 'lay#', 'longtk'].join(' '))
		for (const l of loads) {
			const m = results[l.id]?.median
			if (m) console.log([l.id.padEnd(22), fmt(m.firstRowMs, 8), fmt(m.idleMs, 6), fmt(m.requests, 4), fmt(m.jsKB, 6), fmt(m.domNodes, 6), fmt(m.scriptMs, 7), fmt(m.layoutCount, 4), fmt(m.longTaskMs, 6)].join(' '))
		}
	}
	const traced = Object.entries(results).filter(([, r]) => r.trace)
	for (const [name, r] of traced) {
		const t = r.trace
		console.log(`\nTrace ${name}`)
		console.log(`  main thread by kind: ${JSON.stringify(t.timeline.byKind)}`)
		console.log(`  layouts ${t.timeline.layouts} (forced ${t.timeline.forcedLayouts}, ${t.timeline.forcedLayoutMs}ms); style recalcs ${t.timeline.styleRecalcs} over ${t.timeline.styleElements} elements`)
		console.log(`  top functions (self, of ${t.profile.totalMs}ms):`)
		for (const f of t.profile.functions.slice(0, 15)) console.log(`    ${fmt(f.ms, 7)}ms ${fmt(f.share, 5)}%  ${f.name}   ← ${f.callers.map((c) => `${c.name} (${c.share}%)`).join(', ')}`)
		console.log(`  forced layouts by caller: ${t.timeline.layoutCauses.map((c) => `${c.at} ${c.ms}ms×${c.count}`).join('; ')}`)
		console.log(`  style invalidations: ${t.timeline.invalidations.map((c) => `${c.why} ×${c.count}`).join('; ')}`)
		console.log(`  style recalcs by caller: ${t.timeline.styleCauses.map((c) => `${c.at} ${c.ms}ms×${c.count} (${c.elements} el)`).join('; ')}`)
	}

	if (JSON_OUT) {
		writeFileSync(JSON_OUT, JSON.stringify({ meta: { label: LABEL, port: PORT, date: new Date().toISOString(), chrome: version, throttle: THROTTLE, runs: RUNS, viewport: VIEWPORT, minutes: r1((Date.now() - t0) / 60000) }, scenarios: results }, null, 1))
		console.log(`\nwrote ${JSON_OUT}`)
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
