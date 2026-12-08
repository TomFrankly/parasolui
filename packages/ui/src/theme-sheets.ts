/**
 * Only the theme on screen: an app that imports `@parasolui/tokens/base.css` (the theme-independent tokens and Light) in
 * place of every theme's tokens loads each other theme's file (`@parasolui/tokens/themes/<id>.css`) when it is first shown.
 * The theme state does this when given the URLs:
 *
 *   import { themeSheets } from '@parasolui/tokens/theme-sheets'
 *   export const theme = createTheme({ key: 'my-app:theme', sheets: themeSheets })
 *
 * and an app with its own theme state calls `useThemeSheets(themeSheets)` once, then waits on `loadThemeSheet(id)`
 * before it puts a theme's class on <html>, so a switch never shows a theme half drawn: the old theme stays until the
 * new one's file has loaded. Loaded files stay, so switching back is instant (each theme's rules only match its own
 * classes). A theme preview (ThemeSwatch) asks for its file too, so the picker's cards show every theme's colours.
 *
 * With no sheets set (an app on `parasol.css`, which has every theme), everything here does nothing.
 */

let urls: Record<string, string> | undefined
const loading = new Map<string, Promise<void>>()
const loaded = new Set<string>()

/** Turns per-theme loading on: theme id → URL of its file (`@parasolui/tokens/theme-sheets`). */
export function useThemeSheets(sheets: Record<string, string>) {
	urls = sheets
}

/** True once `useThemeSheets` has been called. */
export const themeSheetsOn = () => urls !== undefined

/** True when a theme can be shown now: its file has loaded, it has none (Light is in base.css), or sheets are off. */
export const themeSheetLoaded = (theme: string) => !urls || !urls[theme] || loaded.has(theme)

/**
 * Loads a theme's file (once) with a <link> at the end of <head>. Resolves when it has loaded, or failed (the theme
 * then draws with base.css's values, which is better than never switching).
 */
export function loadThemeSheet(theme: string): Promise<void> {
	if (themeSheetLoaded(theme) || typeof document === 'undefined') return Promise.resolve()
	let p = loading.get(theme)
	if (!p) {
		p = new Promise<void>((done) => {
			const link = document.createElement('link')
			link.rel = 'stylesheet'
			// link-ok: a stylesheet URL the app's bundler made (@parasolui/tokens/theme-sheets), never a person's link.
			link.href = urls![theme]
			link.dataset.parasolTheme = theme
			const finish = () => {
				loaded.add(theme)
				done()
			}
			link.addEventListener('load', finish, { once: true })
			link.addEventListener('error', finish, { once: true })
			document.head.append(link)
		})
		loading.set(theme, p)
	}
	return p
}

/** Forgets every sheet (tests). */
export function resetThemeSheets() {
	urls = undefined
	loading.clear()
	loaded.clear()
	if (typeof document !== 'undefined') for (const link of document.querySelectorAll('link[data-parasol-theme]')) link.remove()
}
