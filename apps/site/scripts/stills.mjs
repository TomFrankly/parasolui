#!/usr/bin/env node
/**
 * Retakes the hero's still pictures (public/hero/): the first demo as it looks once it has loaded,
 * shown in the frame until the live app takes over. It builds the site, serves the build, opens it
 * in headless Chromium at each size, theme and pixel density, waits for the app, its pictures and
 * its fonts, and saves exactly the app's box as WebP. Needs ImageMagick (`magick`), as the demo
 * data's script does.
 *
 *   npm run stills -w site
 *
 * It also takes the demo cards' thumbnails (public/hero/thumb-<demo>-<theme>.webp): each demo's
 * left part, switched to by its card at the desktop size and scaled down to the card's 384×240 box
 * and twice that, in every theme the Themes section offers (main.ts swaps them when the theme
 * changes). `--thumbs` retakes only those.
 *
 * Rerun it whenever a demo or the frame's size changes, and check the sizes it prints.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { build } from 'vite'

const SITE = fileURLToPath(new URL('..', import.meta.url))
const OUT = join(SITE, 'public/hero')

/** The window each still is taken in: desktop at a common laptop width, phone at a common phone's. */
const SIZES = [
	{ name: 'desktop', width: 1280, height: 900 },
	{ name: 'phone', width: 390, height: 844 },
]
const THEMES = /** @type {const} */ (['light', 'dark'])
const SCALES = [1, 2]
/** WebP quality per density, set to keep a 1x desktop still near 35 KB and a 2x one under 90 KB. It shows for a second or two before the live app replaces it. */
const QUALITY = { 1: 40, 2: 50 }
/** The part of the app's box a thumbnail shows (CSS pixels from its top-left, 16:10), its width at 1x, and its WebP quality per density. */
const THUMB = { width: 960, height: 600, out: 384, quality: { 1: 55, 2: 45 } }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' }

/** Serves `dir` on a free port. */
async function serve(dir) {
	const root = normalize(dir + sep)
	const server = createServer((req, res) => {
		const path = decodeURIComponent((req.url ?? '/').split('?')[0])
		const file = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path))
		if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
			res.statusCode = 404
			return res.end()
		}
		res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
		res.end(readFileSync(file))
	})
	await new Promise((done) => server.listen(0, '127.0.0.1', done))
	return { url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((done) => server.close(done)) }
}

/** Waits until every picture in the app's box has loaded and decoded, and the fonts are ready. */
const settled = () =>
	document.fonts.ready.then(async () => {
		const box = document.getElementById('hero-app').getBoundingClientRect()
		const seen = [...document.querySelectorAll('#hero-app img')].filter((img) => {
			const r = img.getBoundingClientRect()
			return r.bottom > box.top && r.top < box.bottom && r.right > box.left && r.left < box.right
		})
		if (!seen.every((img) => img.complete && img.naturalWidth > 0)) return false
		await Promise.all(seen.map((img) => img.decode().catch(() => {})))
		return true
	})

/** Opens the site at the desktop size and saves a thumbnail of each demo, picked by its card. */
async function thumbnails(browser, url, theme, png) {
	// Tall enough that the whole box is in the window; Light and Dark follow the computer, the rest are picked.
	const context = await browser.newContext({ viewport: { width: 1280, height: 1200 }, deviceScaleFactor: 2, colorScheme: theme === 'dark' ? 'dark' : 'light', reducedMotion: 'reduce' })
	if (theme !== 'light' && theme !== 'dark') await context.addInitScript((t) => localStorage.setItem('parasolui-site:theme', JSON.stringify({ choice: t })), theme)
	const page = await context.newPage()
	await page.goto(url)
	await page.mouse.move(0, 0)
	await page.locator('#hero[data-live]').waitFor({ timeout: 60_000 })
	for (const id of await page.locator('#hero-switch [data-demo]').evaluateAll((cards) => cards.map((c) => c.dataset.demo))) {
		await page.locator(`#hero-switch [data-demo="${id}"]`).click()
		await page.mouse.move(0, 0)
		await page.locator(`#hero-app [data-demo="${id}"] > *`).first().waitFor({ timeout: 60_000 })
		await page.waitForLoadState('networkidle')
		await page.waitForFunction(settled, null, { timeout: 60_000, polling: 250 })
		// Back to the top (the click scrolled to the card), where the app's box is whole in the window.
		await page.evaluate(() => window.scrollTo(0, 0))
		await page.waitForTimeout(500)
		const box = await page.locator('#hero-app').boundingBox()
		const shot = join(png, `thumb-${id}-${theme}.png`)
		await page.screenshot({ path: shot, clip: { x: box.x, y: box.y, width: THUMB.width, height: THUMB.height }, animations: 'disabled', caret: 'hide', scale: 'device' })
		for (const scale of SCALES) {
			const name = `thumb-${id}-${theme}${scale > 1 ? `@${scale}x` : ''}`
			const to = join(OUT, `${name}.webp`)
			execFileSync('magick', [shot, '-strip', '-filter', 'Lanczos', '-resize', `${THUMB.out * scale}x`, '-define', 'webp:method=6', '-quality', String(THUMB.quality[scale]), to])
			console.log(`${name}.webp  ${(statSync(to).size / 1024).toFixed(1)} KB`)
		}
	}
	await context.close()
}

async function main() {
	const dist = mkdtempSync(join(tmpdir(), 'parasol-site-'))
	console.log('Building the site…')
	await build({ root: SITE, configFile: join(SITE, 'vite.config.ts'), logLevel: 'warn', build: { outDir: dist, emptyOutDir: true, reportCompressedSize: false, chunkSizeWarningLimit: Infinity } })
	const server = await serve(dist)
	const browser = await chromium.launch()
	mkdirSync(OUT, { recursive: true })
	const png = mkdtempSync(join(tmpdir(), 'parasol-stills-'))
	try {
		const thumbsOnly = process.argv.includes('--thumbs')
		for (const size of thumbsOnly ? [] : SIZES)
			for (const theme of THEMES)
				for (const scale of SCALES) {
					const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: scale, colorScheme: theme, reducedMotion: 'reduce' })
					const page = await context.newPage()
					await page.goto(server.url)
					await page.mouse.move(0, 0)
					await page.locator('#hero[data-live]').waitFor({ timeout: 60_000 })
					await page.waitForLoadState('networkidle')
					await page.waitForFunction(settled, null, { timeout: 60_000, polling: 250 })
					// One more frame after the last picture decoded.
					await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
					const name = `${size.name}-${theme}${scale > 1 ? `@${scale}x` : ''}`
					const shot = join(png, `${name}.png`)
					await page.locator('#hero-app').screenshot({ path: shot, animations: 'disabled', caret: 'hide', scale: 'device' })
					const to = join(OUT, `${name}.webp`)
					execFileSync('magick', [shot, '-strip', '-define', 'webp:method=6', '-quality', String(QUALITY[scale]), to])
					const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', to], { encoding: 'utf8' }).split(' ')
					console.log(`${name}.webp  ${w}×${h}  ${(statSync(to).size / 1024).toFixed(1)} KB`)
					await context.close()
				}
		// The themes the page's Themes section offers, as the built page lists them.
		const offered = await browser.newPage().then(async (page) => {
			await page.goto(server.url)
			const ids = await page.locator('.lp-theme-list [data-theme]').evaluateAll((all) => all.map((b) => b.dataset.theme))
			await page.close()
			return ids
		})
		for (const theme of offered) await thumbnails(browser, server.url, theme, png)
	} finally {
		await browser.close()
		await server.close()
		rmSync(dist, { recursive: true, force: true })
		rmSync(png, { recursive: true, force: true })
	}
}

await main()
