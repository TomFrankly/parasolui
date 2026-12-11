// The boot script (theme-boot.mjs): the saved theme on <html> before the app's code runs. It must put on exactly what
// the theme state does for every theme, so the app's first paint and its own changes agree.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { themes, themeInfo, baseThemes } from '@parasolui/tokens/themes'
import { THEME_SHEET_SUFFIX, themeBootScript, themePageColors } from '../theme-boot.mjs'
import { createTheme } from './theme.svelte'
import { resetThemeSheets } from './theme-sheets'

const KEY = 'boot:theme'
const root = document.documentElement
const run = (script: string) => new Function(script)()
const state = () => ({ classes: [...root.classList].sort(), scheme: root.style.colorScheme })
const clean = () => {
	root.className = ''
	root.removeAttribute('style')
	root.removeAttribute('data-parasol-page-colors')
	for (const l of document.head.querySelectorAll('link')) l.remove()
}
const computer = (dark: boolean) => vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: dark, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList)
const links = () => [...document.head.querySelectorAll<HTMLLinkElement>('link[data-parasol-theme]')]

beforeEach(() => {
	localStorage.clear()
	clean()
})
afterEach(() => {
	vi.restoreAllMocks()
	resetThemeSheets()
})

describe('themeBootScript', () => {
	it.each([false, true])('sets the same classes and color scheme as the theme state, for every theme (darkClass %s)', (darkClass) => {
		for (const t of themes) {
			localStorage.setItem(KEY, JSON.stringify({ choice: t }))
			clean()
			run(themeBootScript({ key: KEY, darkClass }))
			const booted = state()
			clean()
			createTheme({ key: KEY, darkClass })
			expect(booted, t).toEqual(state())
		}
	})

	it('follows the computer for System and with nothing saved, and takes the fallback', () => {
		computer(true)
		run(themeBootScript({ key: KEY }))
		expect(state().classes).toEqual(['dark-mode', 'parasol-dark'])
		clean()
		computer(false)
		localStorage.setItem(KEY, JSON.stringify({ choice: 'system' }))
		run(themeBootScript({ key: KEY }))
		expect(state()).toEqual({ classes: ['light-mode'], scheme: 'light' })
		clean()
		localStorage.removeItem(KEY)
		run(themeBootScript({ key: KEY, fallback: 'sepia' }))
		expect(state().classes).toEqual(['light-mode', 'parasol-sepia', 'sepia-mode'])
	})

	it('ignores a saved value it doesn’t know, as the theme state does', () => {
		localStorage.setItem(KEY, JSON.stringify({ choice: 'nope' }))
		run(themeBootScript({ key: KEY, fallback: 'dark' }))
		expect(state().classes).toEqual(['dark-mode', 'parasol-dark'])
		clean()
		localStorage.setItem(KEY, '{not json')
		run(themeBootScript({ key: KEY, fallback: 'light' }))
		expect(state().classes).toEqual(['light-mode'])
	})

	it('adds the saved theme’s file, render-blocking, from the address the theme state remembered', () => {
		const href = 'https://app.test/assets/nordDark-abc.css'
		localStorage.setItem(KEY, JSON.stringify({ choice: 'nordDark' }))
		localStorage.setItem(KEY + THEME_SHEET_SUFFIX, JSON.stringify({ theme: 'nordDark', href }))
		run(themeBootScript({ key: KEY }))
		expect(links().map((l) => [l.href, l.getAttribute('blocking'), l.dataset.parasolTheme])).toEqual([[href, 'render', 'nordDark']])
		links()[0].dispatchEvent(new Event('load'))
		expect(links()[0].dataset.parasolState).toBe('loaded')
	})

	it('adds no file for Light or Dark, for another theme’s address, or for an address that isn’t http(s)', () => {
		for (const t of baseThemes) {
			localStorage.setItem(KEY, JSON.stringify({ choice: t }))
			localStorage.setItem(KEY + THEME_SHEET_SUFFIX, JSON.stringify({ theme: t, href: 'https://app.test/x.css' }))
			run(themeBootScript({ key: KEY }))
		}
		localStorage.setItem(KEY, JSON.stringify({ choice: 'sepia' }))
		localStorage.setItem(KEY + THEME_SHEET_SUFFIX, JSON.stringify({ theme: 'nordDark', href: 'https://app.test/x.css' }))
		run(themeBootScript({ key: KEY }))
		localStorage.setItem(KEY + THEME_SHEET_SUFFIX, JSON.stringify({ theme: 'sepia', href: 'javascript:alert(1)' }))
		run(themeBootScript({ key: KEY }))
		expect(links()).toEqual([])
	})

	it('paints the page colors with pageColors, and the theme state takes them off when it paints', () => {
		localStorage.setItem(KEY, JSON.stringify({ choice: 'nordDark' }))
		run(themeBootScript({ key: KEY, pageColors: true }))
		const want = themePageColors.nordDark
		expect(root.style.backgroundColor).not.toBe('')
		expect(root.hasAttribute('data-parasol-page-colors')).toBe(true)
		// jsdom writes colors back as rgb(); compare through a probe.
		const probe = document.createElement('div')
		probe.style.backgroundColor = want.background
		probe.style.color = want.foreground
		expect([root.style.backgroundColor, root.style.color]).toEqual([probe.style.backgroundColor, probe.style.color])
		createTheme({ key: KEY })
		expect([root.style.backgroundColor, root.style.color, root.hasAttribute('data-parasol-page-colors')]).toEqual(['', '', false])
	})

	it('has page colors for every theme, and only when asked', () => {
		for (const t of themes) expect(themePageColors[t], t).toEqual({ background: expect.stringMatching(/^#/), foreground: expect.stringMatching(/^#/) })
		expect(themeBootScript({ key: KEY }).length).toBeLessThan(themeBootScript({ key: KEY, pageColors: true }).length)
		expect(themeBootScript({ key: KEY }).length).toBeLessThan(2600)
		expect(Object.keys(themeInfo)).toEqual([...themes])
	})

	it('keeps a key with `<` from ending the script element early', () => {
		expect(themeBootScript({ key: '</script><b>' })).not.toContain('</script>')
	})
})
