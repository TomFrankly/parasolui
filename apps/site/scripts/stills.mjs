#!/usr/bin/env node
/**
 * Retakes the hero's still pictures (public/hero/): the first demo as it looks once it has loaded,
 * shown in the frame until the live app takes over. It builds the site, serves the build, opens it
 * in headless Chromium at each size and pixel density, in the site's default theme (a first visit's),
 * waits for the app, its pictures and its fonts, and saves exactly the app's box as WebP. Needs ImageMagick (`magick`), as the demo
 * data's script does.
 *
 *   npm run stills -w site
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
const SCALES = [1, 2]
/** WebP quality per density, set to keep a 1x desktop still near 35 KB and a 2x one under 90 KB. It shows for a second or two before the live app replaces it. */
const QUALITY = { 1: 40, 2: 50 }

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

async function main() {
	const dist = mkdtempSync(join(tmpdir(), 'parasol-site-'))
	console.log('Building the site…')
	await build({ root: SITE, configFile: join(SITE, 'vite.config.ts'), logLevel: 'warn', build: { outDir: dist, emptyOutDir: true, reportCompressedSize: false, chunkSizeWarningLimit: Infinity } })
	const server = await serve(dist)
	const browser = await chromium.launch()
	mkdirSync(OUT, { recursive: true })
	const png = mkdtempSync(join(tmpdir(), 'parasol-stills-'))
	try {
		for (const size of SIZES)
			for (const scale of SCALES) {
				// A fresh context, so nothing is saved and the page is in the site's default theme.
				const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: scale, reducedMotion: 'reduce' })
				const page = await context.newPage()
				// Over https, as the live site is: a picture icon (the workspace's face) takes no http address.
				await context.route('https://stills.test/**', async (route) => route.fulfill({ response: await route.fetch({ url: route.request().url().replace('https://stills.test/', server.url) }) }))
				await page.goto('https://stills.test/')
				await page.mouse.move(0, 0)
				await page.locator('#hero[data-live]').waitFor({ timeout: 60_000 })
				await page.waitForLoadState('networkidle')
				await page.waitForFunction(settled, null, { timeout: 60_000, polling: 250 })
				// One more frame after the last picture decoded.
				// A phone's Try this demo bar sits over the still on the page, so it isn't part of the picture.
				await page.addStyleTag({ content: '.lp-open { display: none !important; }' })
				await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
				const name = `${size.name}${scale > 1 ? `@${scale}x` : ''}`
				const shot = join(png, `${name}.png`)
				await page.locator('#hero-app').screenshot({ path: shot, animations: 'disabled', caret: 'hide', scale: 'device' })
				const to = join(OUT, `${name}.webp`)
				execFileSync('magick', [shot, '-strip', '-define', 'webp:method=6', '-quality', String(QUALITY[scale]), to])
				const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', to], { encoding: 'utf8' }).split(' ')
				console.log(`${name}.webp  ${w}×${h}  ${(statSync(to).size / 1024).toFixed(1)} KB`)
				await context.close()
			}
	} finally {
		await browser.close()
		await server.close()
		rmSync(dist, { recursive: true, force: true })
		rmSync(png, { recursive: true, force: true })
	}
}

await main()
