/**
 * The polish checks (states, layers, tiers, status) on a made-up dark theme: each passes as built,
 * and each catches the fault it exists for.
 */
import { describe, expect, it } from 'vitest'
import { checkTheme, type CheckId, type ThemeInput } from './checks'
import { parseColor, type Color } from './color'

const BASE: Record<string, string> = {
	'surface.bg-0': '#1f1f1f',
	'surface.hover': '#2e2e2e',
	'surface.tint-hover': 'rgba(230, 230, 230, 0.045)',
	'surface.tint-active': 'rgba(230, 230, 230, 0.08)',
	'fill.primary-solid': '#3a73e8',
	'menu.bg': '#2b2b2b',
	'text.foreground-strong': '#ffffff',
	'text.foreground': '#e6e6e6',
	'text.muted-foreground': '#b3b3b3',
	'text.subtle-foreground': '#8c8c8c',
	'text.disabled-foreground': '#6b6b6b',
	'text.destructive-text': '#f97d7d',
	'text.warning-text': '#f0c39c',
	'text.success-text': '#d0eed2',
	'text.info-text': '#82aee2',
}
const MIX: Record<string, string> = { 'state.opened-mix': '18%', 'state.selected-mix': '27%' }

const theme = (over: Record<string, string> = {}): ThemeInput => {
	const all = { ...BASE, ...MIX, ...over }
	return {
		scheme: 'dark',
		level: 'standard',
		get: (p) => (all[p] ? (parseColor(all[p]) as Color) : undefined),
		floors: [],
		value: (p) => all[p],
	}
}
const failing = (t: ThemeInput, check: CheckId) => checkTheme(t).filter((f) => f.check === check && !f.pass)

describe('polish checks', () => {
	it('pass a theme in its bands', () => {
		for (const check of ['states', 'layers', 'tiers', 'status'] as const) expect(failing(theme(), check)).toEqual([])
	})

	it('catch a pressed state no stronger than the hover', () => {
		const bad = failing(theme({ 'surface.tint-active': 'rgba(230, 230, 230, 0.05)' }), 'states')
		expect(bad.map((f) => f.token)).toContain('surface.tint-active')
	})

	it('catch a selected row that shouts', () => {
		expect(failing(theme({ 'state.selected-mix': '40%' }), 'states').map((f) => f.token)).toContain('state.selected-mix')
	})

	it('catch a hover fill the page hides', () => {
		expect(failing(theme({ 'surface.hover': '#212121' }), 'states').map((f) => f.token)).toContain('surface.hover')
	})

	it('catch a dark menu the color of the page', () => {
		expect(failing(theme({ 'menu.bg': '#1f1f1f' }), 'layers').map((f) => f.token)).toEqual(['menu.bg'])
	})

	it('catch two text tiers that paint the same gray', () => {
		expect(failing(theme({ 'text.muted-foreground': '#e0e0e0' }), 'tiers').map((f) => f.token)).toContain('text.foreground')
	})

	it('catch an info that matches the error', () => {
		const bad = failing(theme({ 'text.info-text': '#f88080' }), 'status')
		expect(bad.map((f) => `${f.token} ${f.on}`)).toContain('text.info-text text.destructive-text')
	})

	it('leave a grey status to its icon', () => {
		expect(failing(theme({ 'text.info-text': '#bdbdbd' }), 'status')).toEqual([])
	})
})
