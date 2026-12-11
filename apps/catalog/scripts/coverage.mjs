#!/usr/bin/env node
/**
 * The coverage gate: every part in packages/ui/COMPONENTS.md has each kind of test, or a
 * written exemption in apps/catalog/tests/coverage-known.json.
 *
 *   node apps/catalog/scripts/coverage.mjs           the gate: exits 1 on a gap or a stale exemption
 *   node apps/catalog/scripts/coverage.mjs --report  every part and what it has
 *   node apps/catalog/scripts/coverage.mjs --json    the same, as JSON
 *
 * Kinds of test a part needs:
 *
 * - `unit`     a vitest file in packages/<pkg>/src that names the part (any of the names on its
 *              row), or a `.test.svelte` fixture that uses it. Rows that are only types need no
 *              test of any kind.
 * - `example`  a live example in apps/catalog/src/examples (its own file, or another file's
 *              `export const also`). Every example is visited alone by the browser specs, so this
 *              one kind gives the part its axe pass (a11y.spec), its keyboard patterns
 *              (patterns.spec), its open/close leak check (leaks.spec) and its ARIA snapshot.
 * - `aria`     the ARIA snapshot of the example that shows it has been recorded
 *              (tests/aria.spec.ts-snapshots), so a change to its roles and names shows in review.
 *
 * Parts are read from COMPONENTS.md itself (not the generated catalog data), so a part added
 * there is checked straight away, before `npm run data`. An exemption names the part, the kind
 * and a reason; a `todo` one (no test yet) names its issue as `task`. An exemption
 * for something the part now has fails too: remove it in the change that adds the coverage.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { exampleFiles } from './examples.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, '../../..')
const KNOWN = 'apps/catalog/tests/coverage-known.json'
export const KINDS = ['unit', 'example', 'aria']

/** Every row of COMPONENTS.md, with the same ids the catalog gives them (build-data.mjs parts()). */
export function parts(root = repo) {
	const entries = []
	let group = ''
	for (const line of readFileSync(resolve(root, 'packages/ui/COMPONENTS.md'), 'utf8').split('\n')) {
		const heading = /^## (.+)/.exec(line)
		if (heading) group = heading[1]
		if (!group || !line.startsWith('| ') || /^\| (Part|---)/.test(line)) continue
		const cells = line.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim())
		if (cells.length < 3) continue
		const raw = [...cells[0].matchAll(/`([^`]+)`/g)].map((m) => m[1])
		const names = raw.length ? raw.map((n) => n.replace(/^type /, '')) : [cells[0].replace(/`/g, '').trim()]
		const first = names[0].split(/[ ,]/)[0]
		const slug = first.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'part'
		const taken = entries.filter((e) => e.id === `part:${slug}` || e.id.startsWith(`part:${slug}~`)).length
		entries.push({
			id: taken ? `part:${slug}~${taken + 1}` : `part:${slug}`,
			names,
			typesOnly: raw.length > 0 && raw.every((n) => n.startsWith('type ')),
			group,
		})
	}
	return entries
}

/** Every vitest file's text under packages/<pkg>/src. */
function unitTests(root) {
	const out = []
	const walk = (dir) => {
		for (const d of readdirSync(dir, { withFileTypes: true })) {
			if (d.name === 'node_modules' || d.name.startsWith('.')) continue
			const path = join(dir, d.name)
			if (d.isDirectory()) walk(path)
			else if (/\.test\.(ts|js|mjs|svelte)$/.test(d.name)) out.push({ path, text: readFileSync(path, 'utf8') })
		}
	}
	for (const pkg of readdirSync(resolve(root, 'packages'))) {
		const src = resolve(root, 'packages', pkg, 'src')
		if (existsSync(src)) walk(src)
	}
	return out
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** A name as a whole word (`Tile` not in `TilePicker`; `parasol()` as written). */
const named = (name) => new RegExp(`(?<![\\w$])${escape(name)}(?![\\w$])`)

/** What each part has, by kind. */
export function coverage(root = repo) {
	const tests = unitTests(root)
	const examples = exampleFiles(root)
	const snaps = resolve(root, 'apps/catalog/tests/aria.spec.ts-snapshots')
	return parts(root).map((p) => {
		const unit = p.typesOnly ? 'n/a' : (tests.find((t) => p.names.some((n) => named(n).test(t.text)))?.path.slice(root.length + 1) ?? null)
		const file = examples.get(p.id) ?? null
		const base = file && /examples\/([^/]+)\/(.+)\.svelte$/.exec(file)
		const aria = base && existsSync(resolve(snaps, `${base[1]}-${base[2]}.aria.yml`)) ? `${base[1]}-${base[2]}.aria.yml` : null
		return { ...p, has: { unit, example: file, aria } }
	})
}

/** The gate's findings: gaps without an exemption, and exemptions that no longer apply. */
export function gate(root = repo) {
	const rows = coverage(root)
	const known = JSON.parse(readFileSync(resolve(root, KNOWN), 'utf8'))
	const problems = []
	const exempt = (id, kind) => known.find((k) => k.part === id && k.kind === kind)
	for (const k of known) {
		if (!KINDS.includes(k.kind)) problems.push(`${k.part}: exemption for an unknown kind "${k.kind}" (kinds: ${KINDS.join(', ')})`)
		if (!k.reason) problems.push(`${k.part} ${k.kind}: exemption without a reason (write one, or "todo")`)
		if (k.reason === 'todo' && !k.task) problems.push(`${k.part} ${k.kind}: a "todo" exemption names the issue that will add the test, as "task": "#<number>"`)
		if (k.task && !/^#\d+$/.test(k.task)) problems.push(`${k.part} ${k.kind}: task "${k.task}" isn't an issue number ("#<number>")`)
		const row = rows.find((r) => r.id === k.part)
		if (!row) problems.push(`${k.part} ${k.kind}: exemption for a part that is no longer in COMPONENTS.md; remove it from ${KNOWN}`)
		else if (row.has[k.kind]) problems.push(`${k.part} ${k.kind}: has it now (${row.has[k.kind]}); remove its exemption from ${KNOWN}`)
	}
	for (const r of rows) {
		for (const kind of KINDS) {
			if (r.has[kind] || exempt(r.id, kind)) continue
			// A row that is only types has nothing to run or show.
			if (r.typesOnly) continue
			// No ARIA snapshot is only news when there is an example to record one from.
			if (kind === 'aria' && !r.has.example) continue
			problems.push(`${r.id} (${r.names[0]}, ${r.group}): no ${kind} test. ${HOW[kind](r)}`)
		}
	}
	return { rows, problems }
}

const HOW = {
	unit: (r) => `Add a vitest file in its package's src that uses ${r.names[0]}.`,
	example: (r) => `Add apps/catalog/src/examples/part/${r.id.slice(5)}.svelte (or name it in another example's \`also\`).`,
	aria: () => `Record it: npx playwright test tests/aria.spec.ts --update-snapshots in apps/catalog.`,
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const args = process.argv.slice(2)
	const { rows, problems } = gate()
	if (args.includes('--json')) console.log(JSON.stringify({ rows, problems }, null, 2))
	else if (args.includes('--report')) {
		for (const r of rows) console.log(`${r.id.padEnd(28)} ${KINDS.map((k) => `${k} ${r.has[k] ? '✓' : '·'}`).join('  ')}`)
		const full = rows.filter((r) => KINDS.every((k) => r.has[k])).length
		console.log(`${full} of ${rows.length} parts have every kind of test`)
	}
	if (problems.length) {
		console.error(`coverage: ${problems.length} problem${problems.length > 1 ? 's' : ''} (exemptions live in ${KNOWN})`)
		for (const p of problems) console.error(`  ${p}`)
		process.exit(1)
	}
	if (!args.includes('--json')) console.log(`coverage: every one of ${rows.length} parts has its tests or a written exemption`)
}
