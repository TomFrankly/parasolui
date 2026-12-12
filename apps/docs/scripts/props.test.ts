// @vitest-environment node
// The props generator (scripts/props.mjs): which components are public, and what it reads from a
// component's props. Whether the committed files are current is `npm run check:props`.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
// @ts-expect-error plain JS, no types
import { REPO, generate, publicComponents, stale, svelteScripts } from './props.mjs'

type Prop = { name: string; kind: string; type: string; required: boolean; default?: string; bindable?: boolean; description: string }
type Record_ = { file: string; names: { entry: string; name: string }[]; props: Prop[]; extends: string[]; rest?: boolean }

let files: Map<string, string>
const record = (entry: string, name: string): Record_ => {
	const index = JSON.parse(files.get('index.json')!)
	return JSON.parse(files.get(index[entry][name])!)
}
const prop = (r: Record_, name: string) => r.props.find((p) => p.name === name)

beforeAll(() => {
	files = generate().files
}, 60_000)

describe('svelteScripts', () => {
	it('splits the module script, the instance script and its generics', () => {
		const s = svelteScripts('<script module lang="ts">export const A = 1</script>\n<script lang="ts" generics="T extends string">let x = 1</script>')
		expect(s).toEqual({ module: 'export const A = 1', instance: 'let x = 1', generics: 'T extends string' })
	})
})

describe('publicComponents', () => {
	const components = publicComponents(REPO)
	it('finds a component under every name it is exported as, namespaces included', () => {
		const dialog = components.get(join(REPO, 'packages/ui/src/components/dialog/dialog-content.svelte'))
		expect(dialog).toEqual(expect.arrayContaining([{ entry: '@parasolui/ui/dialog', name: 'Content' }, { entry: '@parasolui/ui/dialog', name: 'DialogContent' }]))
	})
	it('leaves out what is not a component', () => {
		const names = [...components.values()].flat().map((n) => n.name)
		expect(names).not.toContain('buttonVariants')
	})
})

describe('a component’s props', () => {
	it('records type as written, default, required and the comment', () => {
		const tag = record('@parasolui/ui/tag', 'Tag')
		expect(prop(tag, 'label')).toMatchObject({ type: 'string', required: true })
		expect(prop(tag, 'size')).toMatchObject({ type: "'sm' | 'md'", required: false, default: "'md'", description: expect.stringContaining('list row') })
	})
	it('marks $bindable props, snippets and events', () => {
		const list = record('@parasolui/ui/desktop', 'ListPane')
		expect(prop(list, 'selected')).toMatchObject({ bindable: true, default: 'null' })
		expect(prop(list, 'row')?.kind).toBe('snippet')
		const cell = record('@parasolui/views', 'CellValue')
		expect(prop(cell, 'ontoggle')?.kind).toBe('event')
	})
	it('names the dependency types it inherits rather than listing their props', () => {
		const button = record('@parasolui/ui/button', 'Button')
		expect(button.extends).toContain('HTMLButtonAttributes')
		expect(prop(button, 'onclick')).toBeUndefined()
		expect(record('@parasolui/ui/dialog', 'Content').extends).toContain('DialogPrimitive.ContentProps')
	})
})

describe('stale', () => {
	let dir = ''
	afterAll(() => rmSync(dir, { recursive: true, force: true }))
	it('reports changed, missing and leftover files', () => {
		dir = mkdtempSync(join(tmpdir(), 'parasol-props-'))
		writeFileSync(join(dir, 'a.json'), 'old\n')
		writeFileSync(join(dir, 'gone.json'), '{}\n')
		const want = new Map([
			['a.json', 'new\n'],
			['b.json', '{}\n'],
		])
		expect(stale(want, dir)).toEqual(['a.json is out of date', 'b.json is missing', "gone.json isn't generated any more"])
	})
})
