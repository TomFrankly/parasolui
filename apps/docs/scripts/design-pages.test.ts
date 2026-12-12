/**
 * The Design section's generated pages (design-pages.mjs): every rule, token, theme, flourish and
 * check the catalog has is on a page the nav lists, each rule at its own heading, and a link to
 * docs/design-rules.md from a component page goes to the docs page, not GitHub.
 */
import { describe, expect, it } from 'vitest'
import { anchorsOf, navIds, readNav, readPage, resolveLink, slug } from './docs-source.mjs'
import { DESIGN_PAGES, FAMILIES, entriesOf, familyPage, rebase, ruleAnchor, tokenEntries } from './design-pages.mjs'

const listed = new Set(navIds(readNav()).map((p) => p.id))
const body = (id: string) => readPage(id)!.body

describe('design pages', () => {
	it('lists every Design page in the nav', () => {
		for (const id of Object.keys(DESIGN_PAGES)) expect(listed.has(id), id).toBe(true)
	})

	it('gives every rule its own heading, once', () => {
		const anchors = anchorsOf(body('design-system/design-rules'))
		expect(new Set(anchors).size).toBe(anchors.length)
		for (const rule of entriesOf('rule')) expect(anchors, `rule ${rule.number}`).toContain(ruleAnchor(rule.number, rule.name))
	})

	it('puts every token on its family’s page', () => {
		for (const family of FAMILIES) {
			const text = body(familyPage(family))
			for (const token of tokenEntries().filter((t) => t.family === family.id)) expect(text, token.id).toContain(`\`${token.name}\``)
		}
	})

	it('names every theme, flourish and check', () => {
		for (const t of entriesOf('theme')) expect(body('design-system/themes')).toContain(`\`${t.theme}\``)
		for (const f of entriesOf('flourish')) expect(anchorsOf(body('design-system/flourishes'))).toContain(slug(f.name))
		for (const c of entriesOf('check')) expect(body('design-system/checks')).toContain(c.name)
	})

	it('sends a rule link to the docs page', () => {
		expect(resolveLink('../design-rules.md#1-no-dashed-borders', 'docs/components/button.md', readNav(), '/docs/')).toMatchObject({ href: '/docs/design-system/design-rules/#1-no-dashed-borders', page: 'design-system/design-rules' })
		expect(resolveLink('../design-tokens.md#rules', 'docs/design-system/design-rules.md', readNav(), '/docs/').page).toBe('design-system/tokens')
	})

	it('points a moved page’s links from its new place', () => {
		expect(rebase('[a](design-tokens.md#x) [b](https://x.dev) [c](#y) ![p](images/a.png)', 'docs/design-rules.md', 'docs/design-system/design-rules.md')).toBe('[a](../design-tokens.md#x) [b](https://x.dev) [c](#y) ![p](../images/a.png)')
	})
})
