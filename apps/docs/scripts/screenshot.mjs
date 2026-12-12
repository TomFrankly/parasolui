/**
 * A docs screenshot at 2× (AGENTS.md: docs screenshots are sharp on a Retina screen):
 *
 *   npm run shot -w docs -- <url> <docs/images/…/name@2x.png> [--size 1280x800] [--light] [--wait 2500]
 *
 * The file is twice the viewport's pixels and is named `@2x`, so a docs page lays it out at the
 * viewport's size (DocsPicture's srcset). Dark by default, as the docs' other pictures are.
 */
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { chromium } from '@playwright/test'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
	const at = args.indexOf(`--${name}`)
	if (at < 0) return fallback
	const [value] = args.splice(at, 2).slice(1)
	return value
}
const light = args.includes('--light') && (args.splice(args.indexOf('--light'), 1), true)
const [width, height] = flag('size', '1280x800').split('x').map(Number)
const wait = Number(flag('wait', '2500'))
const [url, out] = args
if (!url || !out) throw new Error('Usage: npm run shot -w docs -- <url> <docs/images/…/name@2x.png> [--size 1280x800] [--light] [--wait 2500]')
if (!/@2x\.png$/.test(out)) throw new Error(`Name a 2× screenshot name@2x.png, so the page shows it at half its pixels: ${out}`)

// npm runs the script in apps/docs; a path is the repo root's, as the usage line writes it.
const file = resolve(process.env.INIT_CWD ?? process.cwd(), out)
mkdirSync(dirname(file), { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: light ? 'light' : 'dark' })
await page.goto(url)
await page.waitForTimeout(wait)
await page.screenshot({ path: file })
await browser.close()
console.log(`Wrote ${out} (${width * 2}×${height * 2}, shown at ${width}×${height})`)
