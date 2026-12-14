// Every switcher on the landing page and the docs has the kit's one look (polish audit 15; design
// rule 82): no track or border, the chosen option on the active tint, the others the hover tint,
// the same height, corner and type as the kit's SegmentedControl. The header's Human / Agent switch
// and the landing page's window tabs paint before the kit's stylesheet loads, so they write the look
// out by hand; this keeps them from drifting back to a filled pill or a bordered track.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(resolve(__dirname, path), 'utf8')
const kit = read('../../ui/src/desktop/SegmentedControl.svelte')
const audience = read('./AudienceSwitch.svelte')
const windowTabs = read('../../../apps/site/src/page/page.css')

/** The value a CSS property has in the first rule for a selector, fallbacks dropped. */
function prop(css: string, selector: string, name: string): string | undefined {
	const at = css.indexOf(`${selector} {`)
	if (at < 0) return undefined
	const body = css.slice(at, css.indexOf('}', at))
	const m = body.match(new RegExp(`\\n\\s*${name}:\\s*([^;]+);`))
	return m?.[1].replace(/,\s*[^()]*\)/g, ')').trim()
}

describe('the kit switcher', () => {
	it('is still what the hand-written ones copy', () => {
		expect(prop(kit, '.parasol-seg-item', 'border-radius')).toBe('var(--parasol-radius-6)')
		expect(kit).toContain('background: var(--parasol-tint-active)')
		expect(kit).toContain('--parasol-seg-h: var(--parasol-bar-control-h, calc(var(--parasol-control-h-md) - var(--parasol-space-1)))')
		expect(prop(kit, '.parasol-seg-item', 'font-weight')).toBe('500')
	})
})

describe.each([
	{ name: 'Human / Agent switch', css: audience, group: '.parasol-audience', item: '.parasol-audience-opt', chosen: '.parasol-audience::before' },
	{ name: 'window tabs', css: windowTabs, group: '.lp-tabs', item: '.lp-tab', chosen: '.lp-tab-pill' },
])('$name', ({ css, group, item, chosen }) => {
	it('has no track or border', () => {
		for (const sel of [group, item]) {
			expect(prop(css, sel, 'border') ?? '0', sel).toMatch(/^(0|none)$/)
			expect(prop(css, sel, 'box-shadow'), sel).toBeUndefined()
			expect(prop(css, sel, 'background') ?? 'none', sel).toBe('none')
		}
	})
	it('marks the chosen option with the active tint', () => {
		expect(css.slice(css.indexOf(`${chosen}`))).toMatch(/background:\s*var\(--parasol-tint-active/)
	})
	it('has the kit switcher option corner, weight and height', () => {
		expect(prop(css, item, 'border-radius')).toMatch(/^var\(--parasol-radius-6/)
		expect(prop(css, item, 'font-weight')).toBe('500')
		expect(prop(css, item, 'height')).toMatch(/^(calc\(var\(--parasol-control-h-md\) - var\(--parasol-space-1\)\)|var\(--parasol-space-7\))$/)
	})
})
