import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import { themeSheets as kitSheets } from '@parasolui/tokens/theme-sheets'
import { loadThemeSheet, resetThemeSheets, themeSheetLoaded, themeSheetsOn, themeSheetUrl, useThemeSheets } from './theme-sheets'
import { createTheme } from './theme.svelte'

const SHEETS = { dark: '/t/dark.css', nordDark: '/t/nordDark.css', sepia: '/t/sepia.css' }
const link = (theme: string) => document.head.querySelector<HTMLLinkElement>(`link[data-parasol-theme="${theme}"]`)
const finish = async (theme: string, event: 'load' | 'error' = 'load') => {
	link(theme)!.dispatchEvent(new Event(event))
	await Promise.resolve()
	await Promise.resolve()
}
/** What base.css says on :root (THEME_FILES_MARKER): the page has the base themes only. */
const baseCss = () => {
	const style = document.createElement('style')
	style.dataset.test = ''
	style.textContent = ':root { --parasol-theme-files: on; }'
	document.head.append(style)
}
const classes = () => [...document.documentElement.classList].sort()

afterEach(() => {
	resetThemeSheets()
	localStorage.clear()
	document.documentElement.className = ''
	document.documentElement.removeAttribute('style')
	for (const el of document.head.querySelectorAll('style[data-test], link')) el.remove()
})

describe('theme sheets', () => {
	it('do nothing until an app turns them on', async () => {
		expect(themeSheetLoaded('nordDark')).toBe(true)
		await loadThemeSheet('nordDark')
		expect(link('nordDark')).toBeNull()
	})

	it('turn on by themselves when the page has base.css (parasol.css), with the kit’s own files', () => {
		expect(themeSheetsOn()).toBe(false)
		baseCss()
		expect(themeSheetsOn()).toBe(true)
		// Vitest serves a `?url` import as an empty address, so here the files themselves can't load (the bench's build does).
		expect(themeSheetUrl('nordDark')).toBe(kitSheets.nordDark)
		expect(themeSheetUrl('light')).toBeUndefined()
		expect(themeSheetUrl('dark')).toBeUndefined()
	})

	it('stay off with every theme on the page (parasol-all-themes.css has no marker)', () => {
		const style = document.createElement('style')
		style.dataset.test = ''
		style.textContent = ':root { --background: white; }'
		document.head.append(style)
		expect(themeSheetsOn()).toBe(false)
		expect(themeSheetLoaded('nordDark')).toBe(true)
	})

	it('have no file for Light or Dark: both are in base.css', () => {
		expect(Object.keys(kitSheets)).not.toContain('light')
		expect(Object.keys(kitSheets)).not.toContain('dark')
		expect(Object.keys(kitSheets)).toContain('nordDark')
	})

	it('load a theme once, and light (in base.css) never', async () => {
		useThemeSheets(SHEETS)
		expect(themeSheetLoaded('light')).toBe(true)
		const a = loadThemeSheet('nordDark')
		const b = loadThemeSheet('nordDark')
		expect(document.head.querySelectorAll('link[data-parasol-theme]').length).toBe(1)
		expect(link('nordDark')!.getAttribute('href')).toBe('/t/nordDark.css')
		expect(themeSheetLoaded('nordDark')).toBe(false)
		await finish('nordDark')
		expect(await Promise.all([a, b])).toEqual([true, true])
		expect(themeSheetLoaded('nordDark')).toBe(true)
	})

	it('fall back to the theme’s mode when its file fails, and fetch it again the next time', async () => {
		localStorage.setItem('t:theme', JSON.stringify({ choice: 'light' }))
		const theme = createTheme({ key: 't:theme', sheets: SHEETS })
		theme.set('nordDark')
		await finish('nordDark', 'error')
		// Drawn in Dark (base.css's dark rules match dark-mode), and said so.
		expect(classes()).toEqual(['dark-mode', 'parasol-nordDark', 'nordDark-mode'].sort())
		expect(theme.failed).toBe('nordDark')
		expect(link('nordDark')).toBeNull()
		expect(themeSheetLoaded('nordDark')).toBe(false)
		theme.set('light')
		theme.set('nordDark')
		expect(link('nordDark')).not.toBeNull()
		await finish('nordDark')
		expect(theme.failed).toBeNull()
		expect(themeSheetLoaded('nordDark')).toBe(true)
	})

	it('take over the boot script’s link, and replace one from an earlier deploy', async () => {
		useThemeSheets(SHEETS)
		const early = (href: string, state?: string) => {
			const l = document.createElement('link')
			l.rel = 'stylesheet'
			l.href = href
			l.dataset.parasolTheme = 'sepia'
			if (state) l.dataset.parasolState = state
			document.head.append(l)
			return l
		}
		// Already loaded before the app's code ran: nothing more to fetch.
		early('/t/sepia.css', 'loaded')
		expect(await loadThemeSheet('sepia')).toBe(true)
		expect(document.head.querySelectorAll('link[data-parasol-theme="sepia"]').length).toBe(1)
		resetThemeSheets()
		useThemeSheets(SHEETS)
		// An old address: the current file loads, and the old link goes once it has.
		const old = early('/t/sepia-old.css', 'loaded')
		const p = loadThemeSheet('sepia')
		const now = [...document.head.querySelectorAll<HTMLLinkElement>('link[data-parasol-theme="sepia"]')].find((l) => l !== old)!
		expect(now.getAttribute('href')).toBe('/t/sepia.css')
		now.dispatchEvent(new Event('load'))
		expect(await p).toBe(true)
		expect(old.isConnected).toBe(false)
	})

	it('remember the chosen theme’s file for the boot script, and forget it for Light, Dark and System', async () => {
		const theme = createTheme({ key: 't:theme', fallback: 'light', sheets: SHEETS })
		theme.set('sepia')
		await finish('sepia')
		expect(JSON.parse(localStorage.getItem('t:theme:sheet')!)).toEqual({ theme: 'sepia', href: new URL('/t/sepia.css', document.baseURI).href })
		// A theme only tried isn't remembered.
		theme.preview('nordDark')
		await finish('nordDark')
		expect(JSON.parse(localStorage.getItem('t:theme:sheet')!).theme).toBe('sepia')
		theme.preview(null)
		theme.set('system')
		expect(localStorage.getItem('t:theme:sheet')).toBeNull()
	})

	it('keep the old theme on <html> until the new one has loaded', async () => {
		localStorage.setItem('t:theme', JSON.stringify({ choice: 'light' }))
		const theme = createTheme({ key: 't:theme', sheets: SHEETS })
		await theme.ready
		expect(classes()).toEqual(['light-mode'])
		theme.set('nordDark')
		flushSync()
		expect(classes()).toEqual(['light-mode'])
		await finish('nordDark')
		expect(classes()).toEqual(['dark-mode', 'parasol-nordDark', 'nordDark-mode'].sort())
		// Back to a theme already loaded: at once.
		theme.set('light')
		expect(classes()).toEqual(['light-mode'])
		theme.set('nordDark')
		expect(classes()).toEqual(['dark-mode', 'parasol-nordDark', 'nordDark-mode'].sort())
	})

	it('paint only the latest choice when an older file finishes last', async () => {
		const theme = createTheme({ key: 't:theme', fallback: 'light', sheets: SHEETS })
		theme.set('sepia')
		theme.set('dark')
		await finish('dark')
		expect(classes()).toEqual(['dark-mode', 'parasol-dark'].sort())
		await finish('sepia')
		expect(classes()).toEqual(['dark-mode', 'parasol-dark'].sort())
	})

	it('make ready wait for the saved theme', async () => {
		localStorage.setItem('t:theme', JSON.stringify({ choice: 'sepia' }))
		const theme = createTheme({ key: 't:theme', sheets: SHEETS })
		let ready = false
		void theme.ready.then(() => (ready = true))
		await Promise.resolve()
		expect(ready).toBe(false)
		await finish('sepia')
		await theme.ready
		expect(classes()).toEqual(['parasol-sepia', 'light-mode', 'sepia-mode'].sort())
	})
})

describe('parasol.css', () => {
	const read = (f: string) => readFileSync(resolve(__dirname, '../styles', f), 'utf8')
	const body = (f: string) => read(f).split('*/\n').slice(1).join('*/\n')

	it('is parasol-all-themes.css with base.css (Light and Dark, with their hues) for every theme', () => {
		const kept = /\n\/\* Tailwind writes only[\s\S]*?--parasol-tailwind-kept:[^}]*\}\n/
		expect(body('parasol.css').replace(kept, '')).toBe(body('parasol-all-themes.css').replace("@import '@parasolui/tokens/shadcn';\n@import '@parasolui/tokens/hues.css';", "@import '@parasolui/tokens/base.css';"))
		expect(read('parasol-one-theme.css')).toContain("@import './parasol.css';")
	})

	// A theme file loaded later reads only variables that are there.
	it('keeps every Tailwind variable the theme files read', () => {
		const gen = resolve(__dirname, '../../tokens/generated')
		const themeFiles = readdirSync(resolve(gen, 'themes')).map((f) => readFileSync(resolve(gen, 'themes', f), 'utf8'))
		const reads = (css: string) => new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))
		const defined = new Set([...[...themeFiles, readFileSync(resolve(gen, 'base.css'), 'utf8'), readFileSync(resolve(gen, 'effects.css'), 'utf8')].join('\n').matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))
		const base = reads(readFileSync(resolve(gen, 'base.css'), 'utf8'))
		const sheet = read('parasol.css')
		const missing = [...reads(themeFiles.join('\n'))].filter((v) => !defined.has(v)).sort()
		// Read only where they're set: --parasol-tact-d1 under tact.css's data-parasol-tact levels, and
		// --primary-color by the legacy --outline-hover, which nothing reads.
		const elsewhere = ['--parasol-tact-d1', '--primary-color']
		for (const v of missing.filter((v) => !elsewhere.includes(v))) expect(base.has(v) || sheet.includes(`var(${v})`), v).toBe(true)
		expect(missing).toContain('--color-red-400')
	})
})
