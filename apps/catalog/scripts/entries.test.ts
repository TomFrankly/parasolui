// @vitest-environment node
// The packages' public entry points: each is named in package.json `exports` (no `./*`), the list
// and the names each entry exports are in entries.snap.txt (so a PR shows any change to them), the
// repo imports nothing else, and `sideEffects` lets a bundler drop what an app doesn't use.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
// @ts-expect-error plain JS, no types
import { deepImports, exportFor, exportedNames, loadEffects, markedEffectful, packagesOf, reachable } from './entries.mjs'

type Pkg = { dir: string; name: string; exports: Record<string, string>; sideEffects: unknown }

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const pkgs: Pkg[] = packagesOf(root)

/**
 * Modules that run a statement as they load, yet are safe to drop when nothing imports from them:
 * what they do serves only their own exports. Each says why. Anything else that runs code at load
 * goes in its package's `sideEffects`.
 */
const DROP_SAFE: Record<string, string> = {
	'packages/checks/src/spelling.mjs': 'fills its own word table',
	'packages/editor/src/ui/mention-view.ts': 'refreshes only the mention views it draws',
	'packages/ui/src/pointer-intent.ts': 'tracks the pointer for its own pointerMoved()',
	'packages/ui/src/components/writing/setting.svelte.ts': 'reads its own saved setting',
}

/** A `*` pattern is allowed only for a list of generated CSS files (the tokens' themes). */
const generatedCss = (key: string, target: string) => key.endsWith('.css') && /^\.\/generated\//.test(target)

describe('package entry points', () => {
	it('names every entry: no `*` pattern but generated CSS', () => {
		const patterns = pkgs.flatMap((p) => Object.entries(p.exports).filter(([k, t]) => k.includes('*') && !generatedCss(k, t)).map(([k]) => `${p.name} ${k}`))
		expect(patterns).toEqual([])
	})

	it('points every entry at a file that exists', () => {
		const missing = pkgs.flatMap((p) => Object.entries(p.exports).filter(([, t]) => !t.includes('*') && !existsSync(join(p.dir, t))).map(([k, t]) => `${p.name} ${k} → ${t}`))
		expect(missing).toEqual([])
	})

	it('lists every entry and the names it exports (entries.snap.txt)', async () => {
		const lines: string[] = []
		for (const p of pkgs) {
			lines.push(p.name)
			for (const [key, target] of Object.entries(p.exports)) {
				lines.push(`  ${key}${target.includes('*') ? `  (generated: ${target})` : /\.(css|json)$/.test(target) ? '  (file)' : ''}`)
				if (!target.includes('*')) for (const name of exportedNames(join(p.dir, target))) lines.push(`    ${name}`)
			}
		}
		await expect(lines.join('\n') + '\n').toMatchFileSnapshot('./entries.snap.txt')
	})

	it('imports only named entries across the repo', () => {
		const found = deepImports(root, pkgs).map((d: { file: string; line: number; spec: string }) => `${d.file}:${d.line} ${d.spec}`)
		expect(found, 'import an entry the package names (package.json exports), or add one there').toEqual([])
	})
})

describe('sideEffects', () => {
	it('is set for every package', () => {
		expect(pkgs.filter((p) => p.sideEffects === undefined || p.sideEffects === true).map((p) => p.name)).toEqual([])
	})

	it('marks every module that runs code as it loads', () => {
		const unmarked: string[] = []
		for (const p of pkgs)
			for (const file of reachable(p)) {
				const rel = relative(root, file)
				if (DROP_SAFE[rel] || markedEffectful(p, file)) continue
				for (const effect of loadEffects(file)) unmarked.push(`${rel}: ${effect}`)
			}
		expect(unmarked, "add the file to its package's sideEffects, or to DROP_SAFE with the reason it can go").toEqual([])
	})

	it('names only files that exist and run code at load', () => {
		const stale: string[] = []
		for (const p of pkgs) {
			if (!Array.isArray(p.sideEffects)) continue
			const files = [...reachable(p)]
			for (const glob of p.sideEffects as string[]) {
				if (glob.endsWith('.css')) continue
				const hits = files.filter((f) => markedEffectful({ ...p, sideEffects: [glob] }, f))
				if (!hits.some((f) => loadEffects(f).length)) stale.push(`${p.name}: ${glob}`)
			}
		}
		expect(stale).toEqual([])
	})

	it('keeps DROP_SAFE to modules that run code at load', () => {
		expect(Object.keys(DROP_SAFE).filter((f) => !existsSync(join(root, f)) || !loadEffects(join(root, f)).length)).toEqual([])
	})
})

describe('the checks themselves', () => {
	const tmp = mkdtempSync(join(tmpdir(), 'entries-'))
	const write = (rel: string, text: string) => {
		mkdirSync(dirname(join(tmp, rel)), { recursive: true })
		writeFileSync(join(tmp, rel), text)
	}
	afterAll(() => rmSync(tmp, { recursive: true, force: true }))

	it('matches exports keys and patterns', () => {
		const map = { '.': './src/index.ts', './button': './src/button.ts', './themes/*.css': './generated/themes/*.css' }
		expect(exportFor(map, './button')).toBe('./src/button.ts')
		expect(exportFor(map, './themes/dark.css')).toBe('./generated/themes/dark.css')
		expect(exportFor(map, './button/deep')).toBeNull()
	})

	it('finds a deep import, and leaves placeholders and marked lines alone', () => {
		write('packages/a/package.json', JSON.stringify({ name: '@parasolui/a', exports: { '.': './src/index.ts', './b': './src/b.ts' } }))
		write('packages/a/src/index.ts', "export * from './b'\n")
		write('packages/a/src/b.ts', 'export const b = 1\nexport type B = number\n')
		write('apps/x/src/main.ts', ["import { b } from '@parasolui/a/b'", "import { c } from '@parasolui/a/src/c'", "// `@parasolui/a/<name>`", "const t = '@parasolui/a/made-up' // entry-ok: a test's own path"].join('\n'))
		const local = packagesOf(tmp)
		expect(deepImports(tmp, local)).toEqual([{ file: 'apps/x/src/main.ts', line: 2, spec: '@parasolui/a/src/c' }])
		expect(exportedNames(join(tmp, 'packages/a/src/index.ts'))).toEqual(['b', 'type B'])
	})

	it('sees code that runs at load, and not declarations', () => {
		write('packages/a/src/effects.ts', "import './setup'\nimport './look.css'\nimport { x } from './x'\nexport const y = make()\nregister(x)\nif (typeof window !== 'undefined') window.a = 1\n")
		expect(loadEffects(join(tmp, 'packages/a/src/effects.ts'))).toEqual(["import './setup'", 'register(x)', "if (typeof window !== 'undefined') window.a = 1"])
	})
})
