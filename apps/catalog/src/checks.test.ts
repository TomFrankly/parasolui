// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readColor } from '@parasolui/tokens/checks'
import { themeInfo } from '@parasolui/tokens/themes'
import type { Entry } from './catalog'
import { CHECKS, broken, line, runChecks } from './checks'
import data from './data/tokens.json'

const tokens = data.entries as Entry[]
const token = (path: string) => tokens.find((t) => t.path === path)!
const fileIn = (path: string, theme: string) => (token(path).files as Record<string, string>)[theme]
const files = runChecks({ tokens, themes: themeInfo })

describe('the token checks', () => {
	it('pass in every theme as the files stand', () => {
		expect(files.filter((f) => !f.pass).map((f) => line(f))).toEqual([])
		for (const c of CHECKS) expect(files.some((f) => f.check === c.id), c.id).toBe(true)
		expect(new Set(files.map((f) => f.theme)).size).toBe(Object.keys(themeInfo).length)
	})

	it('catch text drafted to the page color, in that theme only', () => {
		const page = (token('surface.bg-0').values as Record<string, string>).nordDark
		const now = runChecks({ tokens, themes: themeInfo, edits: [{ path: 'text.foreground', file: fileIn('text.foreground', 'nordDark'), value: page }] })
		const broke = broken(files, now)
		expect(broke.length).toBeGreaterThan(0)
		expect(new Set(broke.map((f) => f.theme))).toEqual(new Set(['nordDark']))
		expect(broke.some((f) => f.check === 'floors' && f.token === 'text.foreground')).toBe(true)
		// A token that points at it follows the draft.
		expect(broke.some((f) => f.token === 'sidebar.foreground')).toBe(true)
	})

	it('catch a fill drafted under the text on it, and name the text', () => {
		const now = runChecks({ tokens, themes: themeInfo, edits: [{ path: 'fill.primary-solid', file: fileIn('fill.primary-solid', 'light'), value: '{fill.primary-solid-foreground}' }] })
		const broke = broken(files, now)
		expect(broke.map((f) => `${f.theme} ${f.token} on ${f.on}`)).toContain('light fill.primary-solid-foreground on fill.primary-solid')
	})

	it('fail a value they can’t read rather than pass it', () => {
		const now = runChecks({ tokens, themes: themeInfo, edits: [{ path: 'text.foreground', file: fileIn('text.foreground', 'light'), value: 'var(--nope)' }] })
		expect(broken(files, now).some((f) => f.token === 'text.foreground' && /can’t be read/.test(f.detail))).toBe(true)
	})

	it('hold high contrast to its own floors', () => {
		const strong = files.find((f) => f.theme === 'highContrastLight' && f.check === 'floors' && f.token === 'text.foreground-strong')!
		expect(strong.min).toBe(18)
		expect(files.some((f) => f.theme === 'highContrastDark' && f.token === 'border.1' && f.min === 4.5)).toBe(true)
		expect(files.some((f) => f.theme === 'light' && f.token === 'border.1' && f.check === 'floors')).toBe(false)
	})
})

describe('readColor', () => {
	it('reads the forms the token data writes', () => {
		expect(readColor('#fff')).toEqual({ r: 1, g: 1, b: 1, a: 1 })
		expect(readColor('rgb(0 118 217 / 0.2)')!.a).toBe(0.2)
		expect(readColor('hsl(0 0% 96%)')!.r).toBeCloseTo(0.96, 5)
		expect(readColor('transparent')!.a).toBe(0)
		expect(readColor('oklch(1 0 0)')!.g).toBeCloseTo(1, 3)
		expect(readColor('var(--x)')).toBeNull()
	})
})
