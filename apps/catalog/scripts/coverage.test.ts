// @vitest-environment node
// The coverage gate (scripts/coverage.mjs), on a made-up repo: a part's kinds of test,
// exemptions, stale exemptions, and a part added later.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
// @ts-expect-error plain JS, no types
import { coverage, gate } from './coverage.mjs'

let root = ''
const write = (path: string, text: string) => {
	mkdirSync(dirname(join(root, path)), { recursive: true })
	writeFileSync(join(root, path), text)
}

function repo(rows: string[], known: object[] = []) {
	root = mkdtempSync(join(tmpdir(), 'parasol-coverage-'))
	write('packages/ui/COMPONENTS.md', `# Parts\n\n## Lists\n\n| Part | Import | Use it for |\n|---|---|---|\n${rows.join('\n')}\n`)
	write('apps/catalog/tests/coverage-known.json', JSON.stringify(known))
	mkdirSync(join(root, 'apps/catalog/src/examples/part'), { recursive: true })
	mkdirSync(join(root, 'apps/catalog/tests/aria.spec.ts-snapshots'), { recursive: true })
}

afterEach(() => rmSync(root, { recursive: true, force: true }))

const LIST = '| `Lister`, `listerHelp` | `@parasolui/ui/lister` | A list. |' // entry-ok: a made-up part for the test
const TYPE = '| `type ListerRow` | `@parasolui/ui/lister` | One row. |' // entry-ok: a made-up part for the test
const LATER = '| `Newcomer` | `@parasolui/ui/newcomer` | Added by another change. |' // entry-ok: a made-up part for the test

describe('coverage', () => {
	it('finds each kind: a unit test that names the part, its example, and the example’s ARIA snapshot', () => {
		repo([LIST, TYPE])
		write('packages/ui/src/lister.test.ts', `import { listerHelp } from './lister'`)
		write('apps/catalog/src/examples/part/lister.svelte', '<p>x</p>')
		write('apps/catalog/tests/aria.spec.ts-snapshots/part-lister.aria.yml', '- paragraph')
		const [lister, row] = coverage(root)
		expect(lister.has).toEqual({
			unit: 'packages/ui/src/lister.test.ts',
			example: 'apps/catalog/src/examples/part/lister.svelte',
			aria: 'part-lister.aria.yml',
		})
		// A row of types needs no unit test.
		expect(row.has.unit).toBe('n/a')
		expect(gate(root).problems).toEqual([])
	})

	it('matches names as whole words', () => {
		repo([LIST])
		write('packages/ui/src/other.test.ts', `const ListerLike = 1; const myLister = 2`)
		expect(coverage(root)[0].has.unit).toBeNull()
	})

	it('counts an example that shows the part through another file’s `also`', () => {
		repo([LIST])
		write('apps/catalog/src/examples/part/host.svelte', `<script module>export const also = ['part:lister']</script>`)
		expect(coverage(root)[0].has.example).toBe('apps/catalog/src/examples/part/host.svelte')
	})
})

describe('gate', () => {
	it('names a part added later and each kind it lacks', () => {
		repo([LIST, LATER], [
			{ part: 'part:lister', kind: 'unit', reason: 'todo', task: '#1' },
			{ part: 'part:lister', kind: 'example', reason: 'todo', task: '#1' },
		])
		const { problems } = gate(root)
		expect(problems).toHaveLength(2)
		expect(problems[0]).toMatch(/^part:newcomer \(Newcomer, Lists\): no unit test/)
		expect(problems[1]).toMatch(/^part:newcomer \(Newcomer, Lists\): no example test/)
	})

	it('asks for the ARIA snapshot only once there is an example', () => {
		repo([LIST], [{ part: 'part:lister', kind: 'unit', reason: 'todo', task: '#1' }])
		write('apps/catalog/src/examples/part/lister.svelte', '<p>x</p>')
		expect(gate(root).problems).toEqual([expect.stringMatching(/^part:lister .*no aria test/)])
	})

	it('fails an exemption for something the part now has, or for a part that is gone', () => {
		repo([LIST], [
			{ part: 'part:lister', kind: 'unit', reason: 'todo', task: '#1' },
			{ part: 'part:lister', kind: 'example', reason: 'todo', task: '#1' },
			{ part: 'part:gone', kind: 'unit', reason: 'todo', task: '#1' },
		])
		write('packages/ui/src/lister.test.ts', 'Lister')
		const { problems } = gate(root)
		expect(problems).toEqual([
			expect.stringMatching(/^part:lister unit: has it now .*remove its exemption/),
			expect.stringMatching(/^part:gone unit: exemption for a part that is no longer in COMPONENTS.md/),
		])
	})

	it('wants a reason and a known kind on every exemption', () => {
		repo([LIST], [
			{ part: 'part:lister', kind: 'unit', reason: '' },
			{ part: 'part:lister', kind: 'example', reason: 'todo', task: '#1' },
			{ part: 'part:lister', kind: 'speed', reason: 'todo', task: '#1' },
		])
		const { problems } = gate(root)
		expect(problems).toContain('part:lister unit: exemption without a reason (write one, or "todo")')
		expect(problems.some((p: string) => p.includes('unknown kind "speed"'))).toBe(true)
	})

	it('wants an issue on every "todo" exemption; a written reason needs none', () => {
		repo([LIST, TYPE, LATER], [
			{ part: 'part:lister', kind: 'unit', reason: 'todo' },
			{ part: 'part:lister', kind: 'example', reason: 'todo', task: 'later' },
			{ part: 'part:newcomer', kind: 'unit', reason: 'A stylesheet: nothing to unit test' },
			{ part: 'part:newcomer', kind: 'example', reason: 'todo', task: '#1' },
		])
		expect(gate(root).problems).toEqual([
			'part:lister unit: a "todo" exemption names the issue that will add the test, as "task": "#<number>"',
			'part:lister example: task "later" isn\'t an issue number ("#<number>")',
		])
	})
})
