#!/usr/bin/env node
/**
 * npm run catalog -- find <words…>     entries whose name, path, group or summary has every word
 * npm run catalog -- show <id>         one entry, whole, as JSON (`token:radius.sm`, `rule:12`)
 * npm run catalog -- check [theme] [--json]
 *                                      the token rules that check themselves, in every theme (or
 *                                      one); exits 1 when a pair fails
 *
 * npm run catalog -- examples [kind] [--missing]
 *                                      how many entries have an example on their page, by kind,
 *                                      and (--missing) the ones that don't yet
 *
 * The catalog without the app: the same generated entries (src/data), for a terminal or an agent.
 * Every result has the id and the address that opens it in the running catalog.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tokenChecks } from './checks.mjs'
import { exampleFiles, exampleOf } from './examples.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const load = (f) => JSON.parse(readFileSync(resolve(here, '../src/data', f), 'utf8')).entries
const entries = [...load('catalog.json'), ...load('tokens.json')]
const BASE = process.env.CATALOG_URL ?? 'http://localhost:5330'
const link = (e) => `${BASE}/#/${e.kind === 'token' ? e.family : e.kind}/${e.id}`
const one = (v) => (v && typeof v === 'object' ? `${Object.values(v)[0]} (varies by theme)` : v)

const [cmd, ...rest] = process.argv.slice(2)
if (cmd === 'show' && rest[0]) {
	const e = entries.find((x) => x.id === rest[0])
	if (!e) {
		console.error(`catalog: no entry "${rest[0]}". Try: npm run catalog -- find ${rest[0].split(':').pop()}`)
		process.exit(1)
	}
	console.log(JSON.stringify({ ...e, example: exampleOf(e, exampleFiles(resolve(here, '../../..'))), link: link(e) }, null, 2))
} else if (cmd === 'find' && rest.length) {
	const words = rest.map((w) => w.toLowerCase())
	const text = (e) => `${e.id} ${e.name} ${e.path ?? ''} ${(e.also ?? []).join(' ')} ${e.group} ${e.summary} ${e.import ?? ''}`.toLowerCase()
	const found = entries.filter((e) => words.every((w) => text(e).includes(w)))
	for (const e of found) {
		const what = e.kind === 'token' ? one(e.values) : e.summary.length > 100 ? `${e.summary.slice(0, 99)}…` : e.summary
		console.log(`${e.id}\n  ${e.kind === 'rule' ? `${e.number}. ` : ''}${e.name}  [${e.group}]\n  ${what}\n  ${link(e)}`)
	}
	console.log(`${found.length} of ${entries.length} entries`)
} else if (cmd === 'check') {
	const c = await tokenChecks()
	const only = rest.find((a) => !a.startsWith('--'))
	if (only && !c.themeInfo[only]) {
		console.error(`catalog: no theme "${only}". Themes: ${Object.keys(c.themeInfo).join(', ')}`)
		process.exit(1)
	}
	const findings = only ? c.findings.filter((f) => f.theme === only) : c.findings
	const failing = findings.filter((f) => !f.pass)
	if (rest.includes('--json')) console.log(JSON.stringify({ checked: findings.length, failing }, null, 2))
	else {
		for (const check of c.CHECKS) {
			const mine = findings.filter((f) => f.check === check.id)
			const bad = mine.filter((f) => !f.pass)
			console.log(`${bad.length ? 'FAIL' : 'ok  '} ${check.name}  (rule${check.rules.length > 1 ? 's' : ''} ${check.rules.join(', ')})  ${mine.length} checked${bad.length ? `, ${bad.length} failing` : ''}`)
			for (const f of bad) console.log(`       ${c.line(f, c.themeInfo)}${f.where ? `  (${f.where})` : ''}\n       ${BASE}/#/check/check:${f.check}`)
		}
		console.log(`${only ? c.themeInfo[only].label : `${Object.keys(c.themeInfo).length} themes`}: ${failing.length ? `${failing.length} failing` : 'every check passes'}`)
	}
	process.exit(failing.length ? 1 : 0)
} else if (cmd === 'examples') {
	const files = exampleFiles(resolve(here, '../../..'))
	const only = rest.find((a) => !a.startsWith('--'))
	let have = 0
	let all = 0
	for (const [kind, list] of Object.entries(Object.groupBy(entries, (e) => e.kind))) {
		if (only && only !== kind) continue
		const missing = list.filter((e) => !exampleOf(e, files))
		have += list.length - missing.length
		all += list.length
		console.log(`${kind.padEnd(9)} ${String(list.length - missing.length).padStart(4)} of ${list.length}${exampleOf(list[0], files) === 'built-in' ? '  (drawn by its page)' : ''}`)
		if (rest.includes('--missing')) for (const e of missing) console.log(`    ${e.id}  ${e.kind === 'rule' ? `${e.number}. ` : ''}${e.name}${e.state === 'Proposed' ? '  (proposed, not built)' : ''}`)
	}
	console.log(`${have} of ${all} entries have an example. A new one is a file in apps/catalog/src/examples/<kind>/<id>.svelte`)
} else {
	console.log('npm run catalog -- find <words…>\nnpm run catalog -- show <id>\nnpm run catalog -- check [theme] [--json]\nnpm run catalog -- examples [kind] [--missing]')
	process.exit(cmd ? 1 : 0)
}
