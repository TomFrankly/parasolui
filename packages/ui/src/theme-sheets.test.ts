import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import { loadThemeSheet, resetThemeSheets, themeSheetLoaded, useThemeSheets } from './theme-sheets'
import { createTheme } from './theme.svelte'

const SHEETS = { dark: '/t/dark.css', nordDark: '/t/nordDark.css', sepia: '/t/sepia.css' }
const link = (theme: string) => document.head.querySelector<HTMLLinkElement>(`link[data-parasol-theme="${theme}"]`)
const finish = async (theme: string) => {
	link(theme)!.dispatchEvent(new Event('load'))
	await Promise.resolve()
	await Promise.resolve()
}
const classes = () => [...document.documentElement.classList].sort()

afterEach(() => {
	resetThemeSheets()
	localStorage.clear()
	document.documentElement.className = ''
})

describe('theme sheets', () => {
	it('do nothing until an app turns them on', async () => {
		expect(themeSheetLoaded('nordDark')).toBe(true)
		await loadThemeSheet('nordDark')
		expect(link('nordDark')).toBeNull()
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
		await Promise.all([a, b])
		expect(themeSheetLoaded('nordDark')).toBe(true)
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

describe('parasol-one-theme.css', () => {
	it('is parasol.css with base.css for every theme', () => {
		const read = (f: string) => readFileSync(resolve(__dirname, '../styles', f), 'utf8').split('*/\n').slice(1).join('*/\n')
		const kept = /\n\/\* Tailwind writes only[\s\S]*?--parasol-tailwind-kept:[^}]*\}\n/
		expect(read('parasol-one-theme.css').replace(kept, '')).toBe(read('parasol.css').replace("@import '@parasolui/tokens/shadcn';", "@import '@parasolui/tokens/base.css';"))
	})

	// A theme file loaded later reads only variables that are there.
	it('keeps every Tailwind variable the theme files read', () => {
		const gen = resolve(__dirname, '../../tokens/generated')
		const themeFiles = readdirSync(resolve(gen, 'themes')).map((f) => readFileSync(resolve(gen, 'themes', f), 'utf8'))
		const read = (css: string) => new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))
		const defined = new Set([...[...themeFiles, readFileSync(resolve(gen, 'base.css'), 'utf8'), readFileSync(resolve(gen, 'hues.css'), 'utf8'), readFileSync(resolve(gen, 'effects.css'), 'utf8')].join('\n').matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))
		const base = read(readFileSync(resolve(gen, 'base.css'), 'utf8'))
		const sheet = readFileSync(resolve(__dirname, '../styles/parasol-one-theme.css'), 'utf8')
		const missing = [...read(themeFiles.join('\n'))].filter((v) => !defined.has(v)).sort()
		// Read only where they're set: --parasol-tact-d1 under tact.css's data-parasol-tact levels, and
		// --primary-color by the legacy --outline-hover, which nothing reads.
		const elsewhere = ['--parasol-tact-d1', '--primary-color']
		for (const v of missing.filter((v) => !elsewhere.includes(v))) expect(base.has(v) || sheet.includes(`var(${v})`), v).toBe(true)
		expect(missing).toContain('--color-red-400')
	})
})
