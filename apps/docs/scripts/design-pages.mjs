/**
 * The Design section's generated pages: the design rules, the tokens, the themes, the flourishes
 * and the checks. Each is written from the files the catalog reads, so the docs and the catalog
 * can't disagree:
 *
 * - Design rules   docs/design-rules.md (its opening, every `## N. Title` and how they're enforced),
 *                  with the rule's catalog example where it has one
 * - Design tokens  docs/design-tokens.md, and a page per token family from the catalog's token data
 *                  (apps/catalog/src/data/tokens.json, `npm run catalog:data`)
 * - Themes, Flourishes, Checks   the catalog's entries for them (apps/catalog/src/data/catalog.json)
 *
 * docs-source.mjs lists them with the other generated pages (`GENERATED`) and reads their bodies here.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, normalize, relative } from 'node:path'
import { withoutRefMarks } from '@parasolui/checks/ref-marks'
import { REPO, exampleBlocker, exampleFile, slug } from './docs-source.mjs'

export const RULES_FILE = 'docs/design-rules.md'
export const TOKENS_FILE = 'docs/design-tokens.md'
export const CATALOG_DATA = 'apps/catalog/src/data/catalog.json'
export const TOKEN_DATA = 'apps/catalog/src/data/tokens.json'

/**
 * The token families, in the catalog's order (catalog-index.ts `FAMILIES`): its id (`colour`, the
 * catalog's address) and the page's slug and title.
 */
export const FAMILIES = [
	{ id: 'colour', slug: 'color', title: 'Color' },
	{ id: 'type', slug: 'type', title: 'Type' },
	{ id: 'space', slug: 'spacing', title: 'Spacing and sizes' },
	{ id: 'radius', slug: 'radius', title: 'Radius' },
	{ id: 'elevation', slug: 'elevation', title: 'Elevation' },
	{ id: 'motion', slug: 'motion', title: 'Motion' },
	{ id: 'shape', slug: 'shape', title: 'Shape and effects' },
]
const FAMILY_SUMMARY = {
	colour: 'Every color token: the grays and accents, text roles, fills, borders, surfaces and each part’s own colors.',
	type: 'Font families, sizes, weights, line heights and the text roles built from them.',
	space: 'The spacing steps, and the sizes of bars, controls, icons and dialogs.',
	radius: 'Corner radii: the scale, and the radius each part uses.',
	elevation: 'Shadows and elevation: the scale, and the shadow each part uses.',
	motion: 'Durations, easing curves and springs.',
	shape: 'Edges, lifts, rings, glass, the focus ring and the other effects parts are drawn with.',
}

export const familyPage = (family) => `design-system/tokens/${family.slug}`

/** The Design section's generated pages by id: title, summary and the file each is built from. */
export const DESIGN_PAGES = {
	'design-system/design-rules': { title: 'Design rules', summary: 'Every rule the kit’s screens follow: what it asks, why, and what to do instead.', from: RULES_FILE },
	'design-system/tokens': { title: 'Design tokens', summary: 'How the kit’s colors, sizes and motion are named, and the rules for picking one.', from: TOKENS_FILE },
	...Object.fromEntries(FAMILIES.map((f) => [familyPage(f), { title: `${f.title} tokens`, summary: FAMILY_SUMMARY[f.id], from: TOKEN_DATA }])),
	'design-system/themes': { title: 'Themes', summary: 'Every theme the kit ships, by group, with the name to pass to createTheme.', from: CATALOG_DATA },
	'design-system/flourishes': { title: 'Flourishes', summary: 'The small touches of motion and polish the kit adds, which are on by default and what each applies to.', from: CATALOG_DATA },
	'design-system/checks': { title: 'Checks', summary: 'Every check that enforces a design rule, in the tokens and in the code, and the rules each one checks.', from: CATALOG_DATA },
}

const read = (file) => readFileSync(join(REPO, file), 'utf8')
const mtime = (file) => (existsSync(join(REPO, file)) ? statSync(join(REPO, file)).mtimeMs : 0)

let cache = null
/** The catalog's entries and token entries, read again when `npm run catalog:data` rewrites them. */
function catalogData() {
	const key = [CATALOG_DATA, TOKEN_DATA].map(mtime).join()
	if (cache?.key === key) return cache.value
	const entries = existsSync(join(REPO, CATALOG_DATA)) ? JSON.parse(read(CATALOG_DATA)).entries : []
	const tokens = existsSync(join(REPO, TOKEN_DATA)) ? JSON.parse(read(TOKEN_DATA)).entries : []
	cache = { key, value: { entries, tokens } }
	return cache.value
}
/** The catalog's entries of one kind. */
export const entriesOf = (kind) => catalogData().entries.filter((e) => e.kind === kind)
/** The catalog's token entries. */
export const tokenEntries = () => catalogData().tokens

/**
 * Markdown written in one file, with its relative links and pictures pointed from another: a
 * rule's `[design-tokens.md](design-tokens.md)` from docs/design-rules.md still finds its file when
 * it shows on docs/design-system/design-rules.md.
 */
export function rebase(md, fromFile, toFile) {
	return md.replace(/(!?\[[^\]]*\]\()([^)\s]+)(\))/g, (all, open, href, close) => {
		if (/^[a-z][\w+.-]*:/i.test(href) || href.startsWith('#') || href.startsWith('/')) return all
		const target = normalize(join(dirname(fromFile), href)).replace(/\\/g, '/')
		return `${open}${relative(dirname(toFile), target).replace(/\\/g, '/') || '.'}${close}`
	})
}

/** A table cell: one line, its pipes escaped. */
const cell = (text) => String(text ?? '').replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|')
const code = (text) => (text === undefined || text === null || text === '' ? '' : `\`${cell(typeof text === 'string' ? text : JSON.stringify(text)).replace(/`/g, '')}\``)
/** An entry's `::example`, when it has one the docs can show. */
const exampleOf = (label) => {
	const file = exampleFile(label)
	return file && !exampleBlocker(file) ? [`::example[${label}]`] : []
}
const table = (head, rows) => `| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}`

// ── Design rules ─────────────────────────────────────────────────────────────────────────────

/** A rule's heading text and anchor: `57. Name` → `57-name`, the same anchor GitHub gives it. */
export const ruleAnchor = (number, name) => slug(`${number}. ${name}`)

/** docs/design-rules.md's opening (before rule 1) and closing sections (`### …` after the last rule). */
function rulesFrame() {
	const text = withoutRefMarks(read(RULES_FILE))
	const start = text.search(/^## \d+\. /m)
	const opening = text.slice(0, start).replace(/^# .*\n/, '').trim()
	// A rule ends at the next rule or at a `### ` section, as the catalog reads them (build-data.mjs):
	// the sections between two rules are the closing ones.
	const closing = text
		.slice(start)
		.split(/^## (?=\d+\. )/m)
		.flatMap((chunk) => {
			const at = chunk.search(/^### /m)
			return at < 0 ? [] : [chunk.slice(at).replace(/^### /gm, '## ').trim()]
		})
		.join('\n\n')
	return { opening, closing }
}

function rulesBody(id) {
	const { opening, closing } = rulesFrame()
	const file = `docs/${id}.md`
	const out = [rebase(opening, RULES_FILE, file)]
	for (const rule of entriesOf('rule')) {
		out.push(`## ${rule.number}. ${rule.name}`, rebase(rule.body, RULES_FILE, file))
		out.push(...exampleOf(rule.id))
	}
	if (closing) out.push(rebase(closing, RULES_FILE, file))
	return out
}

// ── Tokens ───────────────────────────────────────────────────────────────────────────────────

function tokensBody(id) {
	const text = withoutRefMarks(read(TOKENS_FILE))
		.replace(/^# .*\n/, '')
		.trim()
	const links = FAMILIES.map((f) => `- [${f.title}](${relative('design-system', familyPage(f))}.md): ${FAMILY_SUMMARY[f.id]}`).join('\n')
	return ['Every token, by family:', links, rebase(text, TOKENS_FILE, `docs/${id}.md`)]
}

/** A token's value in the light and dark themes (a token that's the same in every theme has one value). */
const valueIn = (token, theme) => (token.values && typeof token.values === 'object' && !Array.isArray(token.values) && token.themed ? token.values[theme] : token.values)

function familyBody(family) {
	const tokens = tokenEntries().filter((t) => t.family === family.id)
	const groups = Object.groupBy(tokens, (t) => t.group)
	const out = [`The ${family.title.toLowerCase()} tokens, ${tokens.length} of them, as CSS custom properties. A token whose value differs by theme shows it in Light and Dark; the rest have one value.`]
	for (const [group, list] of Object.entries(groups)) {
		const themed = list.some((t) => t.themed)
		const about = (t) => cell([t.deprecated && `Deprecated: ${t.deprecated}`, t.summary].filter(Boolean).join(' '))
		const rows = list.map((t) => (themed ? [code(t.name), code(valueIn(t, 'light')), code(valueIn(t, 'dark')), about(t)] : [code(t.name), code(valueIn(t, 'light')), about(t)]))
		out.push(`## ${group}`, table(themed ? ['Token', 'Light', 'Dark', 'Description'] : ['Token', 'Value', 'Description'], rows))
	}
	return out
}

/** The anchor of a token's group on its family's page. */
export const tokenAnchor = (token) => slug(token.group)

// ── Themes, flourishes and checks ────────────────────────────────────────────────────────────

function themesBody() {
	const themes = entriesOf('theme')
	const out = [
		'Pick a theme with `ThemeMenu`, or set one with `createTheme`. Each theme sets every color token, so a part that styles with the tokens follows it. The **ID** is the name to pass.',
		'::example[part:themepicker]',
	]
	for (const [group, list] of Object.entries(Object.groupBy(themes, (t) => t.group))) {
		out.push(`## ${group}`, table(['Theme', 'ID', 'Appearance', 'Credit'], list.map((t) => [cell(t.name), code(t.theme), t.scheme === 'dark' ? 'Dark' : 'Light', cell(t.credit ?? '')])))
	}
	return out
}

const STATE = { On: 'On by default', Off: 'Off by default', Proposed: 'Proposed, not built yet' }

function flourishesBody(id) {
	const out = ['Flourishes are the small touches the kit adds on top of its parts: motion that settles, focus that glides, edges that fade. Most are on by default; each says which parts it applies to and where its code is.']
	for (const [group, list] of Object.entries(Object.groupBy(entriesOf('flourish'), (f) => f.group))) {
		out.push(`## ${group}`)
		for (const f of list) {
			out.push(`### ${f.name}`, f.summary)
			const facts = [`**${STATE[f.state] ?? f.state}**`]
			if (f.applies?.length) facts.push(`Applies to ${f.applies.map((a) => `\`${a}\``).join(', ')}`)
			if (f.code) facts.push(existsSync(join(REPO, f.code)) ? `Code: [${f.code.split('/').at(-1)}](${relative(dirname(`docs/${id}`), f.code)})` : `Code: \`${f.code}\``)
			out.push(facts.join('. ') + '.')
			out.push(...exampleOf(f.id))
		}
	}
	return out
}

function checksBody() {
	const rules = new Map(entriesOf('rule').map((r) => [r.number, r]))
	const ruleLinks = (numbers) => (numbers ?? []).filter((n) => rules.has(n)).map((n) => `[${n}](design-rules.md#${ruleAnchor(n, rules.get(n).name)})`).join(', ')
	const LEVEL = { error: 'Error', warn: 'Warning' }
	const out = ['Each check enforces a design rule. The token checks run on every theme when the tokens are built (`npm run tokens`); the code checks are `parasol-check`’s lints, which read your source. An error fails a run; a warning is reported.']
	for (const [group, list] of Object.entries(Object.groupBy(entriesOf('check'), (c) => c.group))) {
		const anyRepo = list.some((c) => c.check?.source === 'code')
		out.push(
			`## ${group}`,
			table(
				anyRepo ? ['Check', 'Lint', 'Rules', 'Level', 'How to fix it'] : ['Check', 'Rules', 'Level', 'What it checks'],
				list.map((c) => (anyRepo ? [cell(c.name), code(c.check.id), ruleLinks(c.rules), LEVEL[c.check.level] ?? cell(c.check.level), cell(c.summary)] : [cell(c.name), ruleLinks(c.rules), LEVEL[c.check?.level] ?? '', cell(c.summary)])),
			),
		)
	}
	return out
}

const BODIES = {
	'design-system/design-rules': rulesBody,
	'design-system/tokens': tokensBody,
	'design-system/themes': themesBody,
	'design-system/flourishes': flourishesBody,
	'design-system/checks': checksBody,
	...Object.fromEntries(FAMILIES.map((f) => [familyPage(f), () => familyBody(f)])),
}

/** A Design page's body, or null for an id that isn't one. */
export function designBody(id) {
	const body = BODIES[id]
	return body ? `${body(id).join('\n\n')}\n` : null
}
