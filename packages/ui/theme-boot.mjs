/**
 * The saved theme on <html> before anything else loads: a small script for the top of a page's <head>, so a reload in a
 * theme other than the default paints in it from the first frame (no flash of the wrong theme). It reads the choice
 * `createTheme` saved under the same key and puts on the same classes the theme state does (`theme.svelte.ts`). For a
 * theme that isn't in base.css it also adds that theme's stylesheet, render-blocking, from the address the theme state
 * remembered when it last loaded it (`<key>:sheet`), so the page waits for the theme's colours rather than paint without
 * them. Where that address is gone (a new deploy) or the browser doesn't block on it, the page paints in Light or Dark
 * (the theme's mode class) until the theme state loads the file.
 *
 * The kit's Vite plugin puts it in index.html: `parasol({ theme: { key: 'my-app:theme' } })`, with the key, fallback and
 * darkClass the app gives `createTheme`. A page built some other way (a static landing page that loads the app later)
 * inlines `themeBootScript({ key })` in its <head> itself; `pageColors: true` also paints the page's background and text
 * in the saved theme, for a page whose own CSS doesn't have the kit's tokens yet.
 *
 * Plain JS with no imports but the theme list, so Node (the Vite plugin) and the browser both run it.
 */
import data from '@parasolui/tokens/theme-boot.json' with { type: 'json' }

/** Where the theme state remembers the address of the saved theme's stylesheet: the theme's key and this. */
export const THEME_SHEET_SUFFIX = ':sheet'

/** The attribute the boot script sets on <html> when it painted the page colours, so the theme state takes them off. */
export const PAGE_COLORS_ATTR = 'data-parasol-page-colors'

/**
 * @typedef {object} ThemeBootOptions
 * @property {string} key The storage key `createTheme` remembers the choice under.
 * @property {string} [fallback] The choice before anything is saved (`createTheme`'s fallback): 'system' when left out.
 * @property {boolean} [darkClass] Also put `.dark` on <html> for a dark theme (`createTheme`'s darkClass).
 * @property {boolean} [pageColors] Paint <html>'s background and text in the theme's page colours, for a page whose own
 *   CSS has no kit tokens yet. The theme state takes them off when it paints.
 */

/**
 * What the script runs, given its options and the theme list. Written to run as a string in an old browser too (`var`,
 * no arrows). Also called directly by the tests.
 * @param {{ key: string, fallback: string, darkClass: boolean, pageColors: boolean }} o
 * @param {{ themes: string[], dark: string[], base: string[], page: Record<string, { background: string, foreground: string }> }} d
 */
export function bootTheme(o, d) {
	var root = document.documentElement
	var list = root.classList
	var choice = o.fallback
	var saved = null
	var sheet = null
	try {
		saved = JSON.parse(localStorage.getItem(o.key) || 'null')
	} catch (e) {}
	if (saved && (saved.choice === 'system' || d.themes.indexOf(saved.choice) >= 0)) choice = saved.choice
	var theme = choice === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : choice
	if (d.themes.indexOf(theme) < 0) return
	var dark = d.dark.indexOf(theme) >= 0
	list.add(dark ? 'dark-mode' : 'light-mode')
	if (theme !== 'light') list.add('parasol-' + theme)
	if (theme !== 'light' && theme !== 'dark') list.add(theme + '-mode')
	if (o.darkClass && dark) list.add('dark')
	root.style.colorScheme = dark ? 'dark' : 'light'
	var page = o.pageColors && d.page[theme]
	if (page) {
		root.style.backgroundColor = page.background
		root.style.color = page.foreground
		root.setAttribute('data-parasol-page-colors', '')
	}
	if (d.base.indexOf(theme) >= 0) return
	try {
		sheet = JSON.parse(localStorage.getItem(o.key + ':sheet') || 'null')
	} catch (e) {}
	if (!sheet || sheet.theme !== theme || !/^https?:\/\//.test(sheet.href)) return
	var link = document.createElement('link')
	link.rel = 'stylesheet'
	// link-ok: an http(s) address of the app's own theme stylesheet, which the theme state saved on this origin.
	link.href = sheet.href
	link.setAttribute('blocking', 'render')
	link.setAttribute('data-parasol-theme', theme)
	link.onload = function () {
		link.setAttribute('data-parasol-state', 'loaded')
	}
	link.onerror = function () {
		link.setAttribute('data-parasol-state', 'failed')
	}
	document.head.appendChild(link)
}

/**
 * The script's text, to inline as the first thing in <head> (`<script>…</script>`). About 1 KB, or 2.5 KB with
 * `pageColors`.
 * @param {ThemeBootOptions} options
 * @returns {string}
 */
export function themeBootScript({ key, fallback = 'system', darkClass = false, pageColors = false }) {
	const o = { key, fallback, darkClass, pageColors }
	const d = { themes: data.themes, dark: data.dark, base: data.base, page: pageColors ? data.page : {} }
	// Inside a <script> element, `<` can end it early: JSON keeps none but an app's key, so escape them all.
	const json = (/** @type {unknown} */ v) => JSON.stringify(v).replace(/</g, '\\u003c')
	// The function's own text, without its comment lines and indents.
	const fn = bootTheme.toString().replace(/^\s*\/\/.*\n/gm, '').replace(/\n\s*/g, '\n')
	return `(function(){try{(${fn})(${json(o)},${json(d)})}catch(e){}})()`
}

/** Each theme's page colours (background and text), for a page that paints in a theme before the kit's CSS loads. */
export const themePageColors = /** @type {Record<string, { background: string, foreground: string }>} */ (data.page)
