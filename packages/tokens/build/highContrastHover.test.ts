// @vitest-environment node
/** Design rule 6: High Contrast's hover is a 1px inset outline, the selection stays 2px, and the hover fill is not raised. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HIGH_CONTRAST_HOVER, HIGH_CONTRAST_SELECTED } from './css'

const css = readFileSync(resolve(__dirname, '../generated/tokens.css'), 'utf8')
const rule = (outline: string) => css.split('}').find((block) => block.includes(`outline: ${outline} solid`) && block.includes(':is(:root.parasol-highContrast'))

describe('High Contrast hover', () => {
	it('outlines a hover 1px inside the box', () => {
		const block = rule('1px')!
		expect(block).toContain('outline: 1px solid var(--foreground);')
		expect(block).toContain('outline-offset: -1px;')
		for (const selector of HIGH_CONTRAST_HOVER) expect(block).toContain(`${selector}:hover`)
		expect(block).toContain('[data-highlighted]')
		expect(block).toContain('[data-highlight]')
	})

	it('keeps the selected edge at 2px, and a hover never replaces it', () => {
		const selected = rule('2px')!
		expect(selected).toContain('outline-offset: -2px;')
		for (const selector of HIGH_CONTRAST_SELECTED) expect(rule('1px')).toContain(selector) // listed in the hover rule's :not()
		expect(selected).toContain('[data-highlight]') // a highlight-only row is excluded from the 2px edge
	})

	it('draws the aria-current edge only on a control, not on the plain text that marks the current page', () => {
		const selected = rule('2px')!
		expect(selected).toMatch(/:is\([^)]*button[^)]*\)\[aria-current\]/) // a bare [aria-current] would box a breadcrumb's page name
		expect(selected).not.toMatch(/(^|, )\[aria-current\]/m)
	})

	it('leaves the hover fill at the old near-page solid (floors of 14:1 and 18:1 hold on it)', () => {
		const hover = (theme: string) => JSON.parse(readFileSync(resolve(__dirname, `../tokens/semantic/color.${theme}.json`), 'utf8')).surface.hover.$value.toLowerCase()
		expect(hover('highContrastDark')).toBe('#131313')
		expect(hover('highContrastLight')).toBe('#f0f0f0')
	})
})
