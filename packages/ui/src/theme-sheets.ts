/**
 * Only the theme on screen. `parasol.css` carries the tokens of Light and Dark alone (`@parasolui/tokens/base.css`), so a
 * first visit doesn't wait for, or style, every theme. Each other theme's file (`@parasolui/tokens/themes/<id>.css`)
 * loads when it is first shown: the theme state (`createTheme`) does it on its own when base.css is on the page (it
 * sets `--parasol-theme-files`), and puts a theme's classes on <html> only once its file has loaded, so a switch never
 * shows a theme half drawn: the old theme stays until then. Loaded files stay, so switching back is instant (each
 * theme's rules only match its own classes). A theme preview (ThemeSwatch) asks for its file too, so the picker's cards
 * show every theme's colors.
 *
 * An app on `parasol-all-themes.css` (every theme up front) has no marker, and everything here does nothing. An app with
 * its own theme state calls `useThemeSheets(themeSheets)` once, then waits on `loadThemeSheet(id)` before it puts a
 * theme's class on <html>.
 *
 * A file that doesn't load (offline, or gone after a new deploy) leaves the theme drawn in Light or Dark, whichever its
 * mode is (the base themes' rules match the mode classes), and is fetched again the next time it is wanted.
 */
import { themeSheets as kitSheets } from '@parasolui/tokens/theme-sheets'

/** The custom property base.css sets on :root: the page has the base themes only. */
const MARKER = '--parasol-theme-files'

let given: Record<string, string> | undefined
/** Whether the page has base.css in place of every theme: read from its marker, once the page has a stylesheet. */
let onPage: boolean | undefined
const loading = new Map<string, Promise<boolean>>()
const loaded = new Set<string>()

/** Turns per-theme loading on whatever the page's CSS says: theme id → URL of its file (`@parasolui/tokens/theme-sheets`). */
export function useThemeSheets(sheets: Record<string, string>) {
	given = sheets
}

/** The theme files in use: the ones given, the kit's own when the page has base.css, or none. */
function sheets(): Record<string, string> | undefined {
	if (given) return given
	if (onPage !== undefined) return onPage ? kitSheets : undefined
	if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return undefined
	const marked = getComputedStyle(document.documentElement).getPropertyValue(MARKER).trim() === 'on'
	// Before any stylesheet has loaded (a test page, or a script run too early) the answer isn't final.
	if (marked || document.styleSheets.length > 0) onPage = marked
	return marked ? kitSheets : undefined
}

/** True when themes load as they're shown: `useThemeSheets` was called, or the page has base.css in place of every theme. */
export const themeSheetsOn = () => sheets() !== undefined

/** The address of a theme's file, when it loads on its own (not for the base themes, or with every theme on the page). */
export const themeSheetUrl = (theme: string): string | undefined => sheets()?.[theme]

/** True when a theme can be shown now: its file has loaded, it has none (Light and Dark are in base.css), or sheets are off. */
export const themeSheetLoaded = (theme: string) => {
	const urls = sheets()
	return !urls || !urls[theme] || loaded.has(theme)
}

/** Same file: an address as the page resolved it (a link's href) against one as the bundler wrote it. */
const same = (href: string, url: string) => href === new URL(url, document.baseURI).href

/**
 * Loads a theme's file (once) with a <link> at the end of <head>, or takes over the one the boot script (theme-boot.mjs)
 * added for it. Resolves true once it has loaded; false when it failed, and the next call fetches it again (the theme
 * then draws in Light or Dark, which is better than never switching).
 */
export function loadThemeSheet(theme: string): Promise<boolean> {
	if (themeSheetLoaded(theme) || typeof document === 'undefined') return Promise.resolve(true)
	let p = loading.get(theme)
	if (p) return p
	const url = sheets()![theme]
	const early = [...document.head.querySelectorAll<HTMLLinkElement>(`link[data-parasol-theme="${theme}"]`)].find((l) => same(l.href, url) && l.dataset.parasolState !== 'failed')
	if (early?.dataset.parasolState === 'loaded') {
		loaded.add(theme)
		return Promise.resolve(true)
	}
	p = new Promise<boolean>((done) => {
		let link = early
		if (!link) {
			link = document.createElement('link')
			link.rel = 'stylesheet'
			// link-ok: a stylesheet URL the app's bundler made (@parasolui/tokens/theme-sheets), never a person's link.
			link.href = url
			link.dataset.parasolTheme = theme
		}
		const finish = (ok: boolean) => {
			loading.delete(theme)
			// Every other copy of the theme's file goes (the boot script's from an earlier deploy), and this one too if it failed.
			for (const other of document.head.querySelectorAll<HTMLLinkElement>(`link[data-parasol-theme="${theme}"]`)) if (other !== link || !ok) other.remove()
			if (ok) loaded.add(theme)
			done(ok)
		}
		link.addEventListener('load', () => finish(true), { once: true })
		link.addEventListener('error', () => finish(false), { once: true })
		if (!link.isConnected) document.head.append(link)
	})
	loading.set(theme, p)
	return p
}

/** Forgets every sheet (tests). */
export function resetThemeSheets() {
	given = undefined
	onPage = undefined
	loading.clear()
	loaded.clear()
	if (typeof document !== 'undefined') for (const link of document.querySelectorAll('link[data-parasol-theme]')) link.remove()
}
