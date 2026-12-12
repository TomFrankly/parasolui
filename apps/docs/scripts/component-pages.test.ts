/**
 * The component pages (docs-source.mjs `componentPages`): one per COMPONENTS.md row that names a
 * component, its slug from its first component, helpers on their component's page, and an API
 * Reference whose every `::props` finds its data. check:docs checks each page's directives; this
 * checks the rules that make the pages.
 */
import { describe, expect, it } from 'vitest'
import { componentPages, kebab, navIds, propsMarkdown, propsOf, readComponents, readNav, readPage, resolveDirectives, rowKey } from './docs-source.mjs'

const { groups, byId, byRow, errors } = componentPages()

describe('component pages', () => {
	it('names a slug the way the rule says', () => {
		expect(kebab('DesktopShell')).toBe('desktop-shell')
		expect(kebab('XYPad')).toBe('xy-pad')
		expect(kebab('KpiRow')).toBe('kpi-row')
		expect(kebab('Dialog')).toBe('dialog')
	})

	it('gives every page its own slug', () => {
		expect(errors).toEqual([])
		expect(byId.size).toBe(groups.flatMap((g) => g.pages).length)
	})

	it('has a page for every row that names a component, with its helpers on it', () => {
		expect(byRow.get(rowKey(readComponents().flatMap((g) => g.rows).find((r) => r.names[0] === 'Button')!))?.id).toBe('components/button')
		const button = byId.get('components/button')!
		expect(button.helpers.map((r) => r.names[0])).toContain('buttonVariants')
		expect(byId.get('components/dialog')!.components.map((c) => c.name)).toContain('Dialog.Content')
	})

	it('lists only component pages in the nav, under Components', () => {
		const components = navIds(readNav()).filter((p) => p.section === 'Components')
		expect(components.map((p) => p.id)).toEqual(['components/all', ...groups.flatMap((g) => g.pages.map((p) => p.id))])
	})

	it('ends every page with API Reference, and every ::props finds its data', () => {
		for (const id of byId.keys()) {
			const page = readPage(id)!
			expect(page.body, id).toContain('## API Reference')
			expect(resolveDirectives(page.body).errors, id).toEqual([])
		}
	})

	it('reads a ::props label, and says what is wrong with one it cannot', () => {
		const content = propsOf('Dialog.Content')
		expect(content.source).toBe('packages/ui/src/components/dialog/dialog-content.svelte')
		expect(content.extends).toContain('DialogPrimitive.ContentProps')
		expect(propsMarkdown(content)).toMatch(/^\| Prop \| Type \| Default \| Description \|/)
		expect(() => propsOf('NoSuchPart')).toThrow(/isn't a component/)
		expect(() => propsOf('Header')).toThrow(/components: write it as <import path>#Header/)
		expect(propsOf('@parasolui/ui/calendar#Header').source).toMatch(/calendar/)
	})
})
