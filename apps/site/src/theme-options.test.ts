// The site's default theme: what a first visit to the landing page, the docs and the bench paints in, from the boot
// script on, whatever the computer's light or dark setting. A theme the visitor picked still wins.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { themeBootScript } from '@parasolui/ui/theme-boot'
import { createTheme } from '@parasolui/ui/theme'
import { SITE_THEME, SITE_THEME_DEFAULT } from './theme-options'
import { THEME as DOCS_THEME } from '../../docs/src/theme-options'
import { THEME as BENCH_THEME } from '../../bench/src/theme-options'

const root = document.documentElement
const boot = (options: Parameters<typeof themeBootScript>[0]) => new Function(themeBootScript(options))()
const computer = (dark: boolean) => vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: dark, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList)
const clean = () => {
	root.className = ''
	root.removeAttribute('style')
}

beforeEach(() => {
	localStorage.clear()
	clean()
})
afterEach(() => vi.restoreAllMocks())

describe('the site’s default theme', () => {
	it('is Warm Studio Dark on the landing page, the docs and the bench', () => {
		expect(SITE_THEME_DEFAULT).toBe('warmStudioDark')
		expect(SITE_THEME.fallback).toBe('warmStudioDark')
		expect(BENCH_THEME.fallback).toBe('warmStudioDark')
		// The docs share the landing page's theme, key and all.
		expect(DOCS_THEME).toBe(SITE_THEME)
	})

	it.each([false, true])('is on <html> before the first paint with nothing saved (computer dark: %s)', (dark) => {
		computer(dark)
		for (const options of [SITE_THEME, BENCH_THEME]) {
			clean()
			boot(options)
			expect([...root.classList].sort(), options.key).toEqual(['dark', 'dark-mode', 'parasol-warmStudioDark', 'warmStudioDark-mode'])
			expect(root.style.colorScheme).toBe('dark')
		}
	})

	it('gives way to a theme the visitor picked, and saves only a pick', () => {
		computer(false)
		localStorage.setItem(SITE_THEME.key, JSON.stringify({ choice: 'light' }))
		boot(SITE_THEME)
		expect([...root.classList]).toEqual(['light-mode'])
		localStorage.clear()
		clean()
		const theme = createTheme(SITE_THEME)
		expect(theme.choice).toBe('warmStudioDark')
		flushSync()
		expect(localStorage.getItem(SITE_THEME.key), 'nothing picked, nothing saved').toBeNull()
		theme.set('nordDark')
		flushSync()
		expect(JSON.parse(localStorage.getItem(SITE_THEME.key)!)).toEqual({ choice: 'nordDark' })
	})
})
