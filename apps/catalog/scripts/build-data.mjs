#!/usr/bin/env node
/**
 * npm run catalog:data
 *
 * Reads the repo and writes apps/catalog/src/data/catalog.json: one entry for every piece of the
 * kit. Nothing is written by hand, so the catalog can't drift from the kit:
 *
 * - parts      packages/ui/COMPONENTS.md (every export, kept complete by components.test.ts)
 * - rules      docs/design-rules.md (one per "## N. Title"), each with its longer explanation
 *              from docs/rules/<N>.md when that is written
 * - themes     packages/tokens/generated/themes.ts
 * - flourishes packages/ui/flourishes/<id>.json
 * - tokens     packages/tokens/generated/tokens.ts, into src/data/tokens.json (one entry per
 *              token: its value in every theme, what it's built from, the kit files that use
 *              it and the rules that name it)
 * - checks     the rules that check themselves: the token checks
 *              (packages/tokens/build/theme/checks.json) and parasol-check's lints
 *              (packages/checks/src/lints.mjs). Whether each passes is worked out when the
 *              catalog runs, not written here.
 * - and src/data/catalog-index.json, a few fields of each of those for the window's start.
 * - packages/checks/rules.json: every rule's title and text, its longer explanation and its token
 *   check, so `parasol-check explain` and `rules` work in a copy of the checks package that has
 *   no docs folder beside it.
 *
 * --check writes nothing and exits 1 when a file is stale.
 */
import { transformSync } from 'esbuild'
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EXAMPLES } from '@parasolui/checks/examples'
import { LINTS } from '@parasolui/checks/lints'
import { withoutRefMarks } from '@parasolui/checks/ref-marks'
import { byReview, rulesOf } from '@parasolui/checks/rules-doc'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, '../../..')
const read = (path) => readFileSync(resolve(repo, path), 'utf8')
const out = resolve(here, '../src/data/catalog.json')

/**
 * Where each entry came from (its "From"): `parts` names the parts that came from somewhere of their
 * own, and every other entry is from `kit`. scripts/origins.json says, in a copy of the catalog that
 * keeps that history; without it every entry is Parasol UI's own.
 */
const origins = resolve(here, 'origins.json')
const { kit: KIT, parts: ORIGIN } = existsSync(origins) ? JSON.parse(readFileSync(origins, 'utf8')) : { kit: 'Parasol UI', parts: {} }

const strip = (cell) => cell.replace(/`/g, '').trim()

function parts() {
	const entries = []
	let group = ''
	for (const line of read('packages/ui/COMPONENTS.md').split('\n')) {
		const heading = /^## (.+)/.exec(line)
		if (heading) group = heading[1]
		if (!group || !line.startsWith('| ') || /^\| (Part|---)/.test(line)) continue
		const cells = line.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim())
		if (cells.length < 3) continue
		const names = [...cells[0].matchAll(/`([^`]+)`/g)].map((m) => m[1])
		const name = names.length ? names[0].replace(/^type /, '') : strip(cells[0])
		const first = name.split(/[ ,]/)[0]
		// A stable id (links are kept): the name, numbered only when another part has it too.
		const slug = first.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'part'
		const taken = entries.filter((e) => e.id === `part:${slug}` || e.id.startsWith(`part:${slug}~`)).length
		entries.push({
			id: taken ? `part:${slug}~${taken + 1}` : `part:${slug}`,
			kind: 'part',
			name,
			group,
			summary: cells.slice(2).join(' | '),
			import: strip(cells[1]),
			also: names.slice(1),
			origin: ORIGIN[first] ?? KIT,
		})
	}
	return entries
}

function rules() {
	const text = withoutRefMarks(read('docs/design-rules.md'))
	const enforced = rulesOf(text)
	const entries = []
	const chunks = text.split(/^## (?=\d+\. )/m).slice(1)
	for (const chunk of chunks) {
		const [head, ...rest] = chunk.split('\n')
		const m = /^(\d+)\. (.+)$/.exec(head)
		if (!m) continue
		// The last rule ends where the closing section (### How the rules are enforced) starts.
		const body = rest.join('\n').split(/^### /m)[0].trim()
		const firstPara = body.split(/\n\s*\n/)[0].replace(/\s+/g, ' ')
		const date = /\*\((\d{4}-\d{2}-\d{2})[^)]*\)\*/.exec(body)?.[1]
		entries.push({
			id: `rule:${m[1]}`,
			kind: 'rule',
			number: Number(m[1]),
			name: m[2],
			group: byReview(enforced.get(Number(m[1])).paragraphs.map((p) => p.text)) ? 'Checked by review' : 'Checked by a script',
			summary: firstPara.replace(/\*\(\d{4}-[^)]*\)\*/, '').replace(/[*`]/g, '').trim(),
			date,
			body,
			explain: existsSync(resolve(repo, `docs/rules/${m[1]}.md`)) ? withoutRefMarks(read(`docs/rules/${m[1]}.md`)).trim() : undefined,
			origin: KIT,
		})
	}
	return entries
}

async function themes() {
	const { code } = transformSync(read('packages/tokens/generated/themes.ts'), { loader: 'ts', format: 'esm' })
	const mod = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
	const CATEGORY = { standard: 'Standard', highContrast: 'High contrast', community: 'Community', playful: 'Playful' }
	return mod.themes.map((id) => {
		const info = mod.themeInfo[id]
		return {
			id: `theme:${id}`,
			kind: 'theme',
			theme: id,
			name: info.label,
			group: CATEGORY[info.category] ?? info.category,
			summary: [info.scheme === 'dark' ? 'Dark' : 'Light', info.contrast === 'high' ? 'high contrast' : null, info.credit].filter(Boolean).join(' · '),
			icon: info.icon,
			scheme: info.scheme,
			credit: info.credit,
			seed: existsSync(resolve(repo, `packages/tokens/tokens/themes/${id}.json`)) ? `packages/tokens/tokens/themes/${id}.json` : undefined,
			origin: KIT,
		}
	})
}

function flourishes() {
	const dir = 'packages/ui/flourishes'
	const KIND = { 'token-preset': 'Token preset', css: 'CSS', behaviour: 'Behavior' }
	return readdirSync(resolve(repo, dir))
		.filter((f) => f.endsWith('.json'))
		.map((f) => JSON.parse(read(`${dir}/${f}`)))
		.sort((a, b) => a.number - b.number || a.id.localeCompare(b.id))
		.map((p) => ({
			id: `flourish:${p.id}`,
			kind: 'flourish',
			number: p.number,
			name: p.name,
			group: KIND[p.kind] ?? p.kind,
			summary: p.what,
			state: p.proposed ? 'Proposed' : p.default ? 'On' : 'Off',
			applies: p.applies ?? [],
			code: p.code ?? (p.css ? `${dir}/${p.css}` : undefined),
			ios: p.ios,
			origin: KIT,
		}))
}

const importTs = (code) => import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)

/** Which Foundations page a token is on: by its first path segment, else by its type. */
const FAMILY_BY_PREFIX = {
	font: 'type',
	radius: 'radius',
	shadow: 'elevation',
	'shadow-part': 'elevation',
	elevation: 'elevation',
	duration: 'motion',
	motion: 'motion',
	space: 'space',
	size: 'space',
	shape: 'shape',
	tact: 'shape',
	glass: 'shape',
	'focus-ring': 'shape',
}
const FAMILY_BY_TYPE = { color: 'colour', gradient: 'colour', fontFamily: 'type', duration: 'motion', cubicBezier: 'motion', dimension: 'space', shadow: 'elevation' }
const GROUP_NAME = { gray: 'Grays', blue: 'Accent blue', swatch: 'Swatches', text: 'Text', fill: 'Fills', ai: 'AI surfaces', kbd: 'Key caps', 'shadow-part': 'Part shadows', 'focus-ring': 'Focus ring', tact: 'Tactility' }
const groupName = (seg) => GROUP_NAME[seg] ?? seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, ' ')

/** One value when every theme has the same, else theme → value. */
function perTheme(themes, get) {
	const all = themes.map(get)
	const same = all.every((v) => JSON.stringify(v) === JSON.stringify(all[0]))
	if (same) return all[0]
	return Object.fromEntries(themes.map((t, i) => [t, all[i]]).filter(([, v]) => v !== undefined))
}

/** Every text file in the kit that can name a custom property, with the names it uses. */
function kitUses() {
	const uses = new Map()
	const walk = (dir) => {
		for (const f of readdirSync(resolve(repo, dir), { withFileTypes: true })) {
			const path = `${dir}/${f.name}`
			if (f.isDirectory()) walk(path)
			else if (/\.(svelte|css|ts)$/.test(f.name) && !/\.test\.ts$/.test(f.name)) {
				for (const m of read(path).matchAll(/--[a-zA-Z_][\w-]*/g)) {
					if (!uses.has(m[0])) uses.set(m[0], new Set())
					uses.get(m[0]).add(path.replace(/^packages\/ui\//, ''))
				}
			}
		}
	}
	walk('packages/ui/src')
	walk('packages/ui/styles')
	return uses
}

async function tokens(ruleEntries) {
	const ts = (path) => transformSync(read(path), { loader: 'ts', format: 'esm' }).code
	const themesUrl = `data:text/javascript;base64,${Buffer.from(ts('packages/tokens/generated/themes.ts')).toString('base64')}`
	const mod = await importTs(ts('packages/tokens/generated/tokens.ts').replace(/(["'])\.\/themes\1/g, JSON.stringify(themesUrl)))
	const themes = mod.themes
	const byName = new Map(mod.tokenList.map((t) => [t.name, t.path]))
	const uses = kitUses()
	// Older and shadcn names for a token (`--background`), from aliases.json.
	const also = Object.groupBy(Object.entries(JSON.parse(read('packages/tokens/tokens/aliases.json'))), ([, to]) => (typeof to === 'string' ? to : to.token))
	// The files that set a token's desktop-density value, where it has one of its own.
	const resolver = JSON.parse(read('packages/tokens/tokens/resolver.json'))
	const desktopFiles = (resolver.modifiers?.density?.contexts?.desktop ?? []).map((s) => s.$ref).filter(Boolean)
	const desktopDocs = desktopFiles.map((f) => [f, JSON.parse(read(`packages/tokens/tokens/${f}`))])
	const desktopFileOf = (path) => desktopDocs.find(([, doc]) => path.split('.').reduce((o, k) => o?.[k], doc)?.$value !== undefined)?.[0]
	const refsOf = (text) => [...new Set([...String(text).matchAll(/var\((--[\w-]+)/g)].map((m) => byName.get(m[1])).filter(Boolean))]

	return mod.tokenList.map((t) => {
		const segs = t.path.split('.')
		const seg = segs[0]
		// `font.role.body` is in "Font role"; `radius.sm` in "Radius".
		const group = segs.length > 2 ? `${groupName(seg)} ${segs[1].replace(/-/g, ' ')}` : groupName(seg)
		const family = FAMILY_BY_PREFIX[seg] ?? FAMILY_BY_TYPE[t.type] ?? 'shape'
		const refs = perTheme(themes, (th) => refsOf(t.cssValues?.[th] ?? ''))
		const aliasOf = perTheme(themes, (th) => t.aliasOf?.[th])
		const density = t.scoped?.density?.desktop
		const named = new RegExp(`(?<![\\w-])(${[t.name, ...(also[t.path] ?? []).map(([n]) => n)].join('|')}|${t.path.replace(/[.]/g, '\\.')})(?![\\w-])`)
		const { contrast, knob, derive } = t.meta ?? {}
		return {
			id: `token:${t.path}`,
			kind: 'token',
			name: t.name,
			path: t.path,
			group,
			family,
			tier: t.tier,
			type: t.type,
			summary: t.description ?? '',
			themed: t.themed,
			values: perTheme(themes, (th) => t.values[th]),
			desktop: density,
			aliasOf: aliasOf === undefined ? undefined : aliasOf,
			refs: Array.isArray(refs) && !refs.length ? undefined : refs,
			file: `packages/tokens/tokens/${t.file}`,
			// For saving an edit: the file that sets it (in each theme, when they differ), relative to the token folder.
			src: t.file,
			files: t.files ? perTheme(themes, (th) => t.files[th]) : undefined,
			desktopFile: density ? desktopFileOf(t.path) : undefined,
			deprecated: t.deprecated,
			contrast,
			knob,
			derive,
			spring: t.spring,
			settleMs: t.settleMs,
			also: (also[t.path] ?? []).map(([name]) => name),
			usedIn: [...new Set([t.name, ...(also[t.path] ?? []).map(([name]) => name)].flatMap((n) => [...(uses.get(n) ?? [])]))].sort(),
			rules: ruleEntries.filter((r) => named.test(r.body)).map((r) => r.number),
			origin: KIT,
		}
	})
}

/** One entry per check: what it asks, the rules it enforces, and where it runs. */
function checks() {
	const tokenChecks = JSON.parse(read('packages/tokens/build/theme/checks.json')).map((c) => ({
		id: `check:${c.id}`,
		kind: 'check',
		name: c.name,
		group: 'In the tokens',
		summary: c.about,
		rules: c.rules,
		check: { source: 'tokens', id: c.id, level: 'error' },
		origin: 'Parasol UI',
	}))
	const lints = LINTS.map((l) => ({
		id: `check:${l.id}`,
		kind: 'check',
		name: l.title,
		group: 'In the code',
		summary: l.kitFix ?? l.fix,
		rules: [l.rule],
		check: { source: 'code', id: l.id, level: l.level, kit: Boolean(l.kit), ...(l.kitFix ? { anyRepo: l.fix } : {}) },
		sample: EXAMPLES[l.id],
		origin: KIT,
	}))
	return [...tokenChecks, ...lints]
}

const ruleEntries = rules()
const data = { entries: [...parts(), ...ruleEntries, ...(await themes()), ...flourishes(), ...checks()] }
const tokenData = { entries: await tokens(ruleEntries) }
const json = JSON.stringify(data, null, '\t') + '\n'
const tokenJson = JSON.stringify(tokenData, null, '\t') + '\n'
const tokenOut = resolve(here, '../src/data/tokens.json')
// What the window needs before any page opens (the sidebar's counts, ⌘K's names, an address's
// entry): a few fields of every entry. The whole of catalog.json and tokens.json loads with the
// first page that shows entries (src/catalog-index.ts).
const indexJson = JSON.stringify({ entries: [...data.entries, ...tokenData.entries].map(({ id, kind, name, family }) => (family ? { id, kind, name, family } : { id, kind, name })) }) + '\n'
const indexOut = resolve(here, '../src/data/catalog-index.json')
// parasol-check's own copy of the rules (bin/parasol-check.mjs reads it).
const checksOut = resolve(repo, 'packages/checks/rules.json')
const tokenCheckOf = new Map(JSON.parse(read('packages/tokens/build/theme/checks.json')).flatMap((c) => c.rules.map((n) => [n, c.id])))
const rulesText = withoutRefMarks(read('docs/design-rules.md'))
const ruleHeads = [...rulesText.matchAll(/^## (\d+)\. (.+)$/gm)]
const checksJson =
	JSON.stringify(
		ruleHeads.map((m, i) => {
			const number = Number(m[1])
			const depth = `docs/rules/${number}.md`
			return {
				number,
				title: m[2].trim(),
				body: rulesText.slice(m.index + m[0].length, ruleHeads[i + 1]?.index ?? rulesText.length).split(/^### /m)[0].trim(),
				...(existsSync(resolve(repo, depth)) ? { depth: withoutRefMarks(read(depth)).trim() } : {}),
				...(tokenCheckOf.has(number) ? { tokenCheck: tokenCheckOf.get(number) } : {}),
			}
		}),
		null,
		'\t',
	) + '\n'
const counts = Object.entries(Object.groupBy([...data.entries, ...tokenData.entries], (e) => e.kind)).map(([k, v]) => `${v.length} ${k === 'flourish' ? 'flourishes' : k + 's'}`).join(', ')

if (process.argv.includes('--check')) {
	if (!existsSync(out) || readFileSync(out, 'utf8') !== json || !existsSync(tokenOut) || readFileSync(tokenOut, 'utf8') !== tokenJson || !existsSync(indexOut) || readFileSync(indexOut, 'utf8') !== indexJson || !existsSync(checksOut) || readFileSync(checksOut, 'utf8') !== checksJson) {
		console.error('catalog: apps/catalog/src/data or packages/checks/rules.json is stale. Run `npm run catalog:data` and commit what it writes.')
		process.exit(1)
	}
	console.log(`catalog: up to date (${counts})`)
} else {
	writeFileSync(out, json)
	writeFileSync(tokenOut, tokenJson)
	writeFileSync(indexOut, indexJson)
	writeFileSync(checksOut, checksJson)
	console.log(`catalog: wrote ${data.entries.length + tokenData.entries.length} entries (${counts})`)
}
