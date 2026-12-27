/**
 * A first-time visit to the landing page (apps/site), measured as first-load.spec.ts measures the
 * bench: a production build, served brotli-compressed, opened with an empty cache on a slow network
 * and a 4x slower CPU (perf/first-load.ts SLOW), in a laptop's window and a phone's. The page's text
 * and the hero's still picture are plain HTML and CSS, and the demo app loads after the first paint,
 * so this checks that order holds: the headline paints before any of the demo's files is requested,
 * paints and the live takeover are within budget, nothing moves from navigation until 2 s after the
 * takeover, and the page's own bytes and the demo's JS and CSS don't grow. A second test turns
 * scripts off and checks the page still shows its text, its links and the still. A third reads the
 * page to the end: each live section's code is asked for only once its box nears the window, every
 * one mounts without moving the page, and the whole page's weight stays within budget; then the
 * header's Theme button loads the kit's theme picker on its first click and opens it without a shift,
 * the window's tabs and the cards under it pick the same demo, and the Themes list picks with the keys.
 * Budgets: SITE_LOAD and SITE_SCROLL in perf/budgets.ts. SITE_LOAD_RUNS sets the measured runs (median; default 3).
 */
import { expect, test, type Browser } from '@playwright/test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SITE_LOAD, SITE_SCROLL, type SiteLoad } from './perf/budgets'
import { REPO, SLOW, WINDOWS, buildApp, fetched, kb, median, ms, removeBuild, report, resources, serve, settler, throttle, vitals, type Vitals } from './perf/first-load'

const RUNS = Number(process.env.SITE_LOAD_RUNS ?? 3)
/** How long after the takeover layout shifts still count. */
const AFTER_LIVE_MS = 2000

/** Runs in the page after vitals(): when the live demo has replaced the still. */
function probe() {
	const at = Object.assign((window as any).__load, { live: 0 })
	const seen = new MutationObserver(() => {
		if (!document.querySelector('#hero[data-live]')) return
		seen.disconnect()
		requestAnimationFrame(() => setTimeout(() => (at.live = performance.now()), 0))
	})
	seen.observe(document, { attributes: true, attributeFilter: ['data-live'], subtree: true })
}

type Run = Vitals & {
	live: number
	/** When the demo's first file was requested. */
	appStart: number
	page: ReturnType<typeof fetched>
	app: ReturnType<typeof fetched>
	htmlBytes: number
	/** The files fetched before the demo's first, as `name size`. */
	pageFiles: string[]
}

const isCode = (path: string) => /\.(js|css)$/.test(path)

async function visit(browser: Browser, url: string, size: keyof typeof WINDOWS, ownFiles: Set<string>, slow: boolean): Promise<Run> {
	const context = await browser.newContext(WINDOWS[size])
	const page = await context.newPage()
	try {
		await page.addInitScript(vitals)
		await page.addInitScript(probe)
		const cdp = await throttle(page, slow)
		const settle = settler(cdp)
		await page.goto(url)
		await page.waitForFunction(() => (window as any).__load.live > 0, null, { timeout: 120_000 })
		await page.waitForTimeout(AFTER_LIVE_MS)
		await settle(page, 1000)
		const at = await page.evaluate(() => ({ ...(window as any).__load, htmlBytes: (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).encodedBodySize }))
		const entries = await resources(page)
		// The demo's files are the JS and CSS the page's HTML doesn't name: they load from main.ts.
		const isApp = (path: string) => isCode(path) && !ownFiles.has(path.slice(path.lastIndexOf('/assets/') + 1))
		const appStart = Math.min(...entries.filter((e) => isApp(new URL(e.name).pathname)).map((e) => e.startTime ?? Infinity))
		const before = entries.filter((e) => (e.startTime ?? 0) < appStart)
		return {
			...at,
			appStart,
			page: fetched(before, () => true),
			pageFiles: before.map((e) => `${new URL(e.name).pathname.split('/').pop()} ${kb(e.encodedBodySize)}`),
			app: fetched(entries, isApp),
		}
	} finally {
		await context.close()
	}
}

test.describe('the landing page’s first load', () => {
	test.describe.configure({ timeout: 10 * 60_000 })

	let dist = ''
	let server: Awaited<ReturnType<typeof serve>> | undefined
	/** The files the built index.html names itself (`assets/…`): the page's own CSS and script. */
	let ownFiles = new Set<string>()
	test.beforeAll(async () => {
		test.setTimeout(5 * 60_000)
		dist = await buildApp(join(REPO, 'apps/site'))
		server = await serve(dist, undefined, { smallest: true })
		ownFiles = new Set([...readFileSync(join(dist, 'index.html'), 'utf8').matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map((m) => m[1]))
	})
	test.afterAll(async () => {
		await server?.close()
		if (dist) removeBuild(dist)
	})

	for (const size of Object.keys(WINDOWS) as (keyof typeof WINDOWS)[]) {
		test(`${size}: on a slow network and CPU, the text paints before the demo loads, and paints, takeover, layout shift and bytes stay within budget`, async ({ browser }) => {
			// Unthrottled, not measured: the server compresses each file once, here.
			await visit(browser, server!.url, size, ownFiles, false)
			const runs: Run[] = []
			for (let i = 0; i < RUNS; i++) runs.push(await visit(browser, server!.url, size, ownFiles, true))

			const m = (f: (r: Run) => number) => median(runs.map(f))
			const got: SiteLoad = {
				headlineMs: m((r) => r.painted.headline ?? Infinity),
				fcpMs: m((r) => r.fcp),
				lcpMs: m((r) => r.lcp),
				liveMs: m((r) => r.live),
				shift: Math.max(...runs.map((r) => r.shift)),
				pageKB: m((r) => r.htmlBytes + r.page.bytes) / 1024,
				appKB: m((r) => r.app.bytes) / 1024,
			}
			const budget = SITE_LOAD[size]
			const each = (f: (r: Run) => number) => `runs: ${runs.map((r) => ms(f(r))).join(', ')}`
			const worst = runs.reduce((a, b) => (b.shift > a.shift ? b : a))
			report(
				`Landing page first load, ${size} (${WINDOWS[size].viewport.width}×${WINDOWS[size].viewport.height}): ${SLOW.downMbps} Mbps, ${SLOW.rttMs} ms RTT, CPU ${SLOW.cpu}x slower (median of ${RUNS})`,
				['Measure', 'Median', 'Budget', 'Detail'],
				[
					['Headline painted', ms(got.headlineMs), ms(budget.headlineMs), `${each((r) => r.painted.headline ?? NaN)}; the demo's first file requested at ${ms(m((r) => r.appStart))}`],
					['First contentful paint', ms(got.fcpMs), ms(budget.fcpMs), each((r) => r.fcp)],
					['Largest contentful paint', ms(got.lcpMs), ms(budget.lcpMs), `${each((r) => r.lcp)}; ${runs[0].lcpOf}`],
					['Live demo took over', ms(got.liveMs), ms(budget.liveMs), each((r) => r.live)],
					['Layout shift (worst run)', got.shift.toFixed(4), budget.shift.toFixed(2), worst.shifts.map((s) => `${s.value.toFixed(4)} at ${ms(s.at)} (${s.nodes.join(', ')})`).join('; ') || 'none'],
					['Page before the demo (as sent)', kb(got.pageKB * 1024), kb(budget.pageKB * 1024), `HTML ${kb(runs[0].htmlBytes)}, ${runs[0].pageFiles.join(', ')}; ${kb(runs[0].htmlBytes + runs[0].page.raw)} unpacked`],
					['Demo JS and CSS (brotli)', kb(got.appKB * 1024), kb(budget.appKB * 1024), `${runs[0].app.files} files, ${kb(runs[0].app.raw)} unpacked; ${m((r) => r.longTasks)} long tasks, longest ${ms(m((r) => r.longest))}`],
				],
			)
			for (const r of runs) expect.soft(r.painted.headline, 'the headline painted before the demo’s first file was requested (ms)').toBeLessThan(r.appStart)
			expect.soft(got.headlineMs, 'headline painted (ms)').toBeLessThanOrEqual(budget.headlineMs)
			expect.soft(got.fcpMs, 'first contentful paint (ms)').toBeLessThanOrEqual(budget.fcpMs)
			expect.soft(got.lcpMs, 'largest contentful paint (ms)').toBeLessThanOrEqual(budget.lcpMs)
			expect.soft(got.liveMs, 'live demo took over (ms)').toBeLessThanOrEqual(budget.liveMs)
			expect.soft(got.shift, 'layout shift until 2 s after the takeover').toBeLessThanOrEqual(budget.shift)
			expect.soft(got.pageKB, 'page before the demo (KB, as sent)').toBeLessThanOrEqual(budget.pageKB)
			expect.soft(got.appKB, 'demo JS and CSS (KB, brotli)').toBeLessThanOrEqual(budget.appKB)
		})
	}

	for (const size of Object.keys(WINDOWS) as (keyof typeof WINDOWS)[]) {
		test(`${size}: each live section loads only as it nears the window, mounts without moving the page, and the whole page stays within budget`, async ({ browser }) => {
			const context = await browser.newContext(WINDOWS[size])
			const page = await context.newPage()
			try {
				await page.addInitScript(vitals)
				await page.goto(server!.url)
				await page.locator('#hero[data-live]').waitFor({ timeout: 60_000 })
				await page.waitForTimeout(1500)
				/** Each box's state and how far below the window's bottom it is. */
				const boxes = () =>
					page.locator('.lp-media[data-section]').evaluateAll((all) =>
						all.map((box) => ({
							id: (box as HTMLElement).dataset.section!,
							below: Math.round(box.getBoundingClientRect().top - innerHeight),
							height: Math.round(box.getBoundingClientRect().height),
							asked: box.hasAttribute('data-loading') || box.hasAttribute('data-mounted'),
							done: box.hasAttribute('data-mounted') || box.hasAttribute('data-missing'),
						})),
					)
				const first = await boxes()
				// Unscrolled, only a box within the 600px margin may have asked for its code.
				for (const b of first) expect.soft(b.asked && b.below > 600, `${b.id} loaded ${b.below}px below the window before any scrolling`).toBe(false)
				// Read to the end a little at a time; whatever asks for its code must be near.
				const height = await page.evaluate(() => document.documentElement.scrollHeight)
				for (let y = 0; y <= height; y += 300) {
					const before = await boxes()
					await page.evaluate((top) => window.scrollTo(0, top), y)
					await page.waitForTimeout(120)
					for (const b of await boxes()) {
						const was = before.find((x) => x.id === b.id)!
						if (b.asked && !was.asked) expect.soft(was.below - 300, `${b.id} asked for its code while still far below the window`).toBeLessThanOrEqual(600)
					}
				}
				await expect.poll(async () => (await boxes()).every((b) => b.done), { message: 'every section mounted or reported missing', timeout: 60_000 }).toBe(true)
				await page.waitForTimeout(1500)
				const all = await boxes()
				// Checked by size too: a box that changes only moves the page when what's under it is in the window as it mounts.
				for (const b of all) expect.soft(b.height, `${b.id}'s box is as tall as before its section mounted`).toBe(first.find((f) => f.id === b.id)!.height)
				const load = await page.evaluate(() => ({ ...(window as any).__load, marks: performance.getEntriesByType('mark').filter((m) => m.name.startsWith('section:')).map((m) => ({ id: m.name.slice(8), at: m.startTime })) }))
				const entries = await resources(page)
				const htmlBytes = await page.evaluate(() => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).encodedBodySize)
				const total = (htmlBytes + fetched(entries, () => true).bytes) / 1024
				// What each section adds: the JS and CSS first asked for after its mark and before the next one.
				const marks = [...load.marks].sort((a: { at: number }, b: { at: number }) => a.at - b.at) as { id: string; at: number }[]
				const rows = marks.map((mark, i) => {
					const end = marks[i + 1]?.at ?? Infinity
					const own = fetched(entries.filter((e) => (e.startTime ?? 0) >= mark.at && (e.startTime ?? 0) < end), isCode)
					return [mark.id, kb(own.bytes), `${own.files} files, ${kb(own.raw)} unpacked`]
				})
				const missing = all.filter((b) => !marks.some((m) => m.id === b.id)).map((b) => b.id)
				const budget = SITE_SCROLL[size]
				report(
					`Landing page read to the end, ${size} (${WINDOWS[size].viewport.width}×${WINDOWS[size].viewport.height}), unthrottled`,
					['Section', 'JS and CSS it adds (brotli)', 'Detail'],
					[...rows, ...missing.map((id) => [id, '–', 'no section yet: its box keeps the placeholder']), ['Whole page', kb(total * 1024), `budget ${kb(budget.totalKB * 1024)}; layout shift ${load.shift.toFixed(4)} (budget ${budget.shift})${load.shifts.length ? `: ${load.shifts.map((s: { value: number; nodes: string[] }) => `${s.value.toFixed(4)} (${s.nodes.join(', ')})`).join('; ')}` : ''}`]],
				)
				// The header's Theme button loads the kit's picker on its first click only, opens it over the page without moving
				// anything, and Escape gives focus back to the button.
				const before = (await resources(page)).length
				await page.evaluate(() => window.scrollTo(0, 0))
				await page.locator('#theme-btn').click()
				const menu = page.getByTestId('theme-menu')
				await expect(menu, 'the theme picker opened').toBeVisible()
				// The first cards draw with the menu, the rest just after.
				await expect.poll(() => menu.locator('[data-theme], [role="option"]').count(), 'the picker lists every theme').toBeGreaterThanOrEqual(35)
				const picker = fetched((await resources(page)).slice(before), isCode)
				await page.keyboard.press('Escape')
				await expect(menu).toBeHidden()
				await expect(page.locator('#theme-btn'), 'focus back on the Theme button').toBeFocused()
				// The window's tabs and the cards under it are one control: the arrow keys move the tab, both follow.
				await page.locator('.lp-tab[aria-selected="true"]').focus()
				await page.keyboard.press('ArrowRight')
				await expect(page.locator('.lp-tab[data-demo="notes"]'), 'the arrow key picked the next tab').toHaveAttribute('aria-selected', 'true')
				await expect(page.locator('.lp-tab[data-demo="notes"]')).toBeFocused()
				await expect(page.locator('.lp-demo[data-demo="notes"]'), 'its card follows').toHaveAttribute('aria-pressed', 'true')
				await page.locator('.lp-demo[data-demo="data"]').click()
				await expect(page.locator('.lp-tab[data-demo="data"]'), 'a card picks its tab').toHaveAttribute('aria-selected', 'true')
				// The Themes section's list is one tab stop listing every theme; moving in it picks, and the page follows.
				const list = page.locator('.lp-theme-list')
				const options = list.locator('[role="option"]')
				expect(await options.count(), 'the list has every theme').toBeGreaterThanOrEqual(35)
				await list.locator('[aria-selected="true"]').focus()
				await page.keyboard.press('End')
				const last = options.last()
				await expect(last, 'End picked the last theme').toHaveAttribute('aria-selected', 'true')
				await expect(last).toBeFocused()
				await expect(page.locator('html'), 'the page took that theme').toHaveClass(new RegExp(`\\bparasol-${await last.getAttribute('data-theme')}\\b`))
				await page.keyboard.press('Home')
				await expect(options.first(), 'Home picked the first').toHaveAttribute('aria-selected', 'true')
				expect(await list.locator('[tabindex="0"]').count(), 'one tab stop').toBe(1)
				// Whichever way a demo is picked, and after a theme change or a resize, its tab is the chosen one, the
				// tab's fill (the sliding pill) ends up on it, and the app shows that demo.
				const picked = async (id: string, how: string) => {
					await expect(page.locator(`.lp-tab[data-demo="${id}"]`), `${how}: its tab is chosen`).toHaveAttribute('aria-selected', 'true')
					await expect(page.locator(`#hero-app [data-demo]`), `${how}: the app shows it`).toHaveAttribute('data-demo', id, { timeout: 15_000 })
					await expect
						.poll(
							() =>
								page.evaluate((id) => {
									const pill = document.querySelector('.lp-tab-pill')!
									const r = pill.getBoundingClientRect()
									const t = document.querySelector(`.lp-tab[data-demo="${id}"]`)!.getBoundingClientRect()
									return !pill.getAnimations().length && r.left >= t.left - 1 && r.right <= t.right + 1 && r.width >= t.width - 1
								}, id),
							{ message: `${how}: the pill sits on ${id}'s tab`, timeout: 3000 },
						)
						.toBe(true)
				}
				const ids = await page.locator('.lp-tab').evaluateAll((all) => all.map((t) => (t as HTMLElement).dataset.demo!))
				for (const order of [ids, [...ids].reverse(), [ids[1], ids[0], ids.at(-1)!, ids[1]]])
					for (const id of order) {
						await page.locator(`.lp-tab[data-demo="${id}"]`).click()
						await picked(id, `tab ${id}`)
					}
				for (const id of [...ids].reverse()) {
					await page.locator(`.lp-demo[data-demo="${id}"]`).click()
					await picked(id, `card ${id}`)
				}
				const was = page.viewportSize()!
				await page.setViewportSize({ width: 560, height: was.height })
				await page.locator(`.lp-tab[data-demo="${ids[1]}"]`).click()
				await picked(ids[1], 'a narrow window')
				await page.setViewportSize(was)
				await picked(ids[1], 'after the window grew again')
				const after = await page.evaluate(() => (window as any).__load.shift)
				rows.push(['theme picker (first click)', kb(picker.bytes), `${picker.files} files, ${kb(picker.raw)} unpacked`])
				report(`Landing page's Theme button, ${size}`, ['Part', 'JS and CSS it adds (brotli)', 'Detail'], [rows.at(-1)!])
				expect.soft(after, 'layout shift once the theme picker has opened').toBeLessThanOrEqual(budget.shift)
				expect.soft(load.shift, 'layout shift over the whole scroll').toBeLessThanOrEqual(budget.shift)
				expect.soft(total, 'the whole page once every section has loaded (KB, as sent)').toBeLessThanOrEqual(budget.totalKB)
			} finally {
				await context.close()
			}
		})
	}

	test('with scripts off, the page shows its text, its links and the still, in the site’s default theme', async ({ browser }) => {
		const backgrounds: Record<string, Set<string>> = { light: new Set(), dark: new Set() }
		for (const size of Object.keys(WINDOWS) as (keyof typeof WINDOWS)[])
			for (const colorScheme of ['light', 'dark'] as const) {
				const context = await browser.newContext({ ...WINDOWS[size], colorScheme, javaScriptEnabled: false })
				const page = await context.newPage()
				const what = `${size}, ${colorScheme}`
				try {
					await page.goto(server!.url)
					await expect(page.locator('h1'), what).toBeVisible()
					const links = await page.locator('a[href]:visible').evaluateAll((all) => all.map((a) => a.getAttribute('href')!))
					expect(links.length, `${what}: visible links`).toBeGreaterThan(3)
					expect(links.filter((href) => !href || href.includes('%')), `${what}: links with no address or an unfilled one`).toEqual([])
					const still = page.locator('#hero-still img')
					await expect(still, what).toBeVisible()
					await expect.poll(() => still.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), `${what}: the still loaded`).toBe(true)
					const [hero, img, src] = await Promise.all([page.locator('#hero').boundingBox(), still.boundingBox(), still.evaluate((img: HTMLImageElement) => img.currentSrc)])
					expect(img, `${what}: the still fills the app's box`).toEqual(hero)
					expect(src, `${what}: the still for this window`).toMatch(new RegExp(`/hero/${size}(@2x)?\\.webp$`))
					await expect(page.locator('#theme-btn'), `${what}: the Theme button, which needs scripts`).toBeHidden()
					await expect(page.locator('.lp-media[data-section] .lp-ph').first(), `${what}: the live sections' placeholders`).toBeVisible()
					expect(await page.locator('.lp-sec h2').count(), `${what}: the sections' headings`).toBeGreaterThanOrEqual(6)
					// The packages aren't on npm yet (site.config.mjs `published`), so nothing says to install them.
					// (The agent prompt's plain `npm install`, which installs the copied app, isn't one.)
					await expect(page.getByText(/npm (i|install) @/), `${what}: no install command while unpublished`).toHaveCount(0)
					backgrounds[colorScheme].add(await page.evaluate(() => getComputedStyle(document.body).backgroundColor))
				} finally {
					await context.close()
				}
			}
		// The site's default theme (apps/site/src/theme-options.ts) whatever the computer's setting, as the still is: dark.
		const all = new Set([...backgrounds.light, ...backgrounds.dark])
		expect(all.size, 'one background, whatever the window or the computer’s setting').toBe(1)
		const [r, g, b] = [...all][0].match(/\d+/g)!.map(Number)
		expect(r + g + b, 'a dark background').toBeLessThan(150)
	})

	// The Look lab too: its attributes and variables, its boot script and the kit's tact.css it brings
	// (tact.css's keyframes, which nothing else in the build has).
	test('the build carries none of the dev server’s menu, markup mode or Look lab', () => {
		const files = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(html|js|css)$/.test(f.name))
		const found = files.flatMap((f) => {
			const text = readFileSync(join(f.parentPath, f.name), 'utf8')
			// No `data-markup-ui`: the visitor's markup mode (the Markup cell's "Try it on this page") marks its own toolbar with it.
			return ['lp-dev', 'Dev menu', '__markup/find', 'data-parasol-src', 'Look lab', 'look-lab', 'parasolLab', 'data-lab-', '--lab-', 'parasol-tact-breathe', 'parasol-tact-stripes']
				.filter((s) => text.includes(s)).map((s) => `${f.name}: ${s}`)
		})
		expect(files.length, 'the build has files to look in').toBeGreaterThan(10)
		expect(found, 'dev-only code in the build').toEqual([])
	})
})
