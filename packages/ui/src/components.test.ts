/**
 * COMPONENTS.md lists every export of @parasolui/ui (design-system proposal 0): a small model reads it
 * before building a part of its own, so a part missing from it is a part that gets rebuilt by hand.
 * Read as text, like boundary.test.ts. Fails when:
 * - an entry point in package.json `exports` isn't named as `@parasolui/ui/<path>`;
 * - a helper module under src/ (`@parasolui/ui/<file>` through the `./*` export) isn't named;
 * - a value or type exported from `@parasolui/ui/desktop` isn't listed as `Name` / `type Name`;
 * - a component's own export (`default as X`, `Root as X`, a named helper) isn't listed.
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const PKG = join(__dirname, '..')
const doc = readFileSync(join(PKG, 'COMPONENTS.md'), 'utf8')
const read = (f: string) => readFileSync(join(PKG, f), 'utf8')
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')

/** Exported names of an index file: `default as X`, `Y as X`, plain `X` and `type X` in export lists. */
function exportsOf(text: string): string[] {
	const names: string[] = []
	for (const m of strip(text).matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g))
		for (const part of m[1].split(',')) {
			const p = part.trim().replace(/^type\s+/, '')
			if (!p) continue
			const as = /\bas\s+(\w+)$/.exec(p)
			names.push(as ? as[1] : p)
		}
	for (const m of strip(text).matchAll(/export\s+(?:const|function|class)\s+(\w+)/g)) names.push(m[1])
	return names
}

const listed = (name: string) => new RegExp('`(?:type )?' + name + '`').test(doc)

describe('COMPONENTS.md, the kit index', () => {
	it('names every entry point in package.json', () => {
		const pkg = JSON.parse(read('package.json'))
		const internal = ['./*.svelte', './*', './components/toast/toast-store.svelte', './desktop/shellTooltip.svelte', './flourish/flag.svelte']
		const missing = Object.keys(pkg.exports)
			.filter((k) => !internal.includes(k))
			.filter((k) => !doc.includes(`@parasolui/ui/${k.slice(2)}`))
		expect(missing, 'add a line for each to packages/ui/COMPONENTS.md').toEqual([])
	})

	it('names every helper module under src/', () => {
		const skip = ['app-icons.ts', 'icon.svelte']
		const helpers = readdirSync(join(PKG, 'src'))
			.filter((f) => /\.(ts|svelte)$/.test(f) && !/\.test\.|fixture/.test(f) && !skip.includes(f))
			.map((f) => f.replace(/\.ts$/, ''))
		const missing = helpers.filter((h) => !doc.includes(`@parasolui/ui/${h}`))
		expect(missing).toEqual([])
		expect(doc).toContain('@parasolui/ui/icon.svelte')
	})

	it('lists every export of @parasolui/ui/desktop', () => {
		const missing = exportsOf(read('src/desktop/index.ts')).filter((n) => !listed(n))
		expect(missing).toEqual([])
	})

	it('lists every export of @parasolui/ui/chat', () => {
		const missing = exportsOf(read('src/chat/index.ts')).filter((n) => !listed(n))
		expect(missing).toEqual([])
	})

	it("lists every component's own exports", () => {
		const missing: string[] = []
		for (const dir of readdirSync(join(PKG, 'src/components'))) {
			const index = join('src/components', dir, 'index.ts')
			if (!existsSync(join(PKG, index))) continue
			// The shadcn parts (Root, Content, Trigger…) are reached through the namespace the
			// line names; the component's own names and helpers must be listed.
			const parts = /^(Root|Content|Trigger|Item|Group|Label|Portal|Close|Title|Description|Header|Footer|Action|Cancel|Body|Overlay|Separator|Value|List|Provider|Scrollbar|Sub\w*|Checkbox\w+|Radio\w+|Group\w+|Scroll\w+|Card\w+|Content\w+|Dialog\w+|Sheet\w+|Popover\w+|DropdownMenu\w+|Select\w+|Tooltip\w+|Calendar\w+|Cell|Day|Grid\w*|Head\w*|Heading|Months?|Month\w+|Nav|NextButton|PrevButton|Year\w+|Caption|Scrim|Panel|Danger\w*|Shortcut|Props|CardContent|ContentStatic)$/
			for (const n of exportsOf(read(index))) {
				if (parts.test(n) && n !== 'CalendarRoot') continue
				if (!listed(n)) missing.push(`${dir}: ${n}`)
			}
		}
		expect(missing).toEqual([])
	})

	it('catches a missing export', () => {
		expect(exportsOf("export { default as Foo } from './foo.svelte'\nexport { Root as Bar, type Baz }")).toEqual(['Foo', 'Bar', 'Baz'])
		expect(listed('NoSuchPart')).toBe(false)
		expect(listed('ListPane')).toBe(true)
	})
})
