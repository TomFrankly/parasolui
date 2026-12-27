/**
 * The docs as files: `docs/nav.json`, each page's Markdown and front matter, the code a `::file`
 * shows, the catalog example a `::example` embeds, and the pages built from other files (All
 * components, from packages/ui/COMPONENTS.md). Plain Node with no Markdown parser, so the Vite
 * plugin, `check:docs`, the llms.txt build and the tests all read the docs the same way.
 *
 * A page's id is its path under docs/ without `.md` (`start/quick-start`). The first page in the
 * nav is the docs' home; every other page is at `<base><id>/`.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, normalize, relative, resolve } from 'node:path'
import { exampleFiles } from '../../catalog/scripts/examples.mjs'
import { DESIGN_PAGES, designBody } from './design-pages.mjs'

// From the file's own folder: under a test's jsdom, import.meta.url isn't a file: address.
export const REPO = resolve(import.meta.dirname, '../../..') + '/'
export const DOCS = join(REPO, 'docs')
export const REPO_URL = process.env.DOCS_REPO_URL ?? 'https://github.com/TomFrankly/parasolui'
/** Where the docs are served, with its trailing slash (`DOCS_BASE=/ npm run build -w docs` for a root). */
export const BASE = process.env.DOCS_BASE ?? '/docs/'
/**
 * The catalog's address, for "Catalog" links (`<url>#/part/button`), or null for none. The docs'
 * Components and Design pages took over the catalog's reference, so the docs link to it only when
 * DOCS_CATALOG_URL says where one is.
 */
export const CATALOG_URL = process.env.DOCS_CATALOG_URL || null
/** The site's home page (the landing page), which the docs sit under. */
export const HOME_URL = process.env.DOCS_HOME_URL ?? '/'
/** The demo app (the bench), the header's Demo link: served beside the docs, at the site's /demo/. */
export const DEMO_URL = process.env.DOCS_DEMO_URL ?? '/demo/'
/** The site's own address, for llms.txt's absolute links. */
export const SITE_URL = process.env.DOCS_SITE_URL ?? 'https://parasolui.thomasjfrank.com'

/** Front matter fields a page may have. */
export const FIELDS = ['title', 'summary', 'parts', 'code', 'status']
export const STATUSES = ['ready', 'draft', 'stub']

/**
 * Pages that come from another file, by id: written here, never by hand. The component pages
 * (`generatedOf`) are too. The Design section's (rules, tokens, themes, flourishes, checks) are in
 * design-pages.mjs.
 */
export const GENERATED = {
	'components/all': { title: 'All components', summary: 'Every part the kit exports, what it is for, and where to read more.', from: 'packages/ui/COMPONENTS.md' },
	...DESIGN_PAGES,
}

/** A generated page's title, summary and source by id (All components, or a component's page), or null for a page written by hand. */
export function generatedOf(id) {
	if (GENERATED[id]) return GENERATED[id]
	const page = componentPages().byId.get(id)
	return page ? { title: page.title, summary: page.summary, from: COMPONENTS_FILE } : null
}

/** One `key: value` line per field; a value in brackets is a list. Enough for the fields above. */
export function parseMeta(raw) {
	const meta = {}
	for (const line of raw.split('\n')) {
		const m = /^([\w-]+):\s*(.*?)\s*$/.exec(line)
		if (!m) continue
		const value = m[2]
		const unquote = (s) => s.replace(/^(['"])(.*)\1$/, '$2')
		meta[m[1]] = value.startsWith('[') && value.endsWith(']') ? value.slice(1, -1).split(',').map((s) => unquote(s.trim())).filter(Boolean) : unquote(value)
	}
	return meta
}

/** The page fields edit mode changes: the title, the summary and the status. */
export const EDITED_FIELDS = ['title', 'summary', 'status']

/** A field's value as a front matter line writes it: quoted when YAML would read it otherwise. */
function metaValue(value) {
	if (!/^[\s'"[{>|*&!%@`#-]|: | #|\s$/.test(value)) return value
	return value.includes("'") ? `"${value.replace(/"/g, "'")}"` : `'${value}'`
}

/**
 * `head` (a page's front matter, kept byte for byte) with the edited fields changed: each line is
 * replaced where it is, a new field goes before the closing `---`, an empty summary is removed.
 * Other fields and their order are kept. Throws on an empty title or an unknown status.
 */
export function withMeta(head, meta) {
	if (!head) throw new Error('The page has no front matter.')
	let out = head
	for (const key of EDITED_FIELDS) {
		if (!(key in meta)) continue
		const value = String(meta[key] ?? '').replace(/\s+/g, ' ').trim()
		if (key === 'title' && !value) throw new Error('A page needs a title.')
		if (key === 'status' && !STATUSES.includes(value)) throw new Error(`The status is one of ${STATUSES.join(', ')}.`)
		const line = new RegExp(`^${key}:.*\n`, 'm')
		const next = value ? `${key}: ${metaValue(value)}\n` : ''
		out = line.test(out) ? out.replace(line, () => next) : next ? out.replace(/\n---\n/, () => `\n${next}---\n`) : out
	}
	return out
}

/**
 * A file as its front matter (`head`, kept byte for byte, with the blank line after it), its fields
 * and its body. A save writes `head` back as it was and the editor's Markdown after it.
 */
export function splitPage(text) {
	const m = /^---\n([\s\S]*?)\n---\n(?:\n)?/.exec(text)
	if (!m) return { head: '', meta: {}, body: text }
	return { head: m[0], meta: parseMeta(m[1]), body: text.slice(m[0].length) }
}

/**
 * docs/nav.json, with each `{ "from": "packages/ui/COMPONENTS.md" }` entry replaced by the
 * component pages, a group per COMPONENTS.md section (`componentPages`).
 */
export function readNav() {
	const nav = JSON.parse(readFileSync(join(DOCS, 'nav.json'), 'utf8'))
	const expand = (entries) =>
		entries.flatMap((e) => {
			if (typeof e === 'string') return [e]
			if (e.from === COMPONENTS_FILE) return componentPages().groups.map((g) => ({ group: g.title, pages: g.pages.map((p) => p.id) }))
			return [{ ...e, pages: expand(e.pages ?? []) }]
		})
	return { ...nav, sections: nav.sections.map((s) => ({ ...s, pages: expand(s.pages) })) }
}

/**
 * A section's entries as a list of page ids, in order. An entry is a page's id, or a group of pages
 * (`{ "group": "Shell", "pages": [...] }`), which the nav draws as a row that folds them, as
 * Mintlify's does; groups can hold groups.
 */
export const pagesIn = (entries) => entries.flatMap((e) => (typeof e === 'string' ? [e] : pagesIn(e.pages ?? [])))

/** The nav as a list: each page's id with its section, in order. */
export const navIds = (nav = readNav()) => nav.sections.flatMap((s) => pagesIn(s.pages).map((id) => ({ id, section: s.title })))

export const pageFile = (id) => `docs/${id}.md`

/**
 * A page as the docs app needs it, or null when its file is missing. `dev`: the dev server's
 * reading, where a component page carries its hand-written part even while that is a draft.
 */
export function readPage(id, { dev = false } = {}) {
	const generated = GENERATED[id]
	if (generated) return { id, file: null, head: '', meta: { title: generated.title, summary: generated.summary, status: 'ready' }, body: generatedBody(id), generated: generated.from }
	const component = componentPages().byId.get(id)
	if (component) return componentPage(component, dev)
	const path = join(REPO, pageFile(id))
	if (!existsSync(path)) return null
	return { id, file: pageFile(id), ...splitPage(readFileSync(path, 'utf8')) }
}

/** The pages a build shows: drafts and stubs are on the dev server only. */
export const shown = (page, dev) => dev || (page.meta.status ?? 'draft') === 'ready'

/** Where a page is served, from the docs' base. */
export const pageHref = (id, nav = readNav(), base = BASE) => (navIds(nav)[0]?.id === id ? base : `${base}${id}/`)

// ── Directives ───────────────────────────────────────────────────────────────────────────────

/** A leaf directive alone on its line: `::name[label]{attributes}` (the editor's own reading of one). */
export const DIRECTIVE_LINE = /^::([A-Za-z][\w-]*)(?:\[((?:\\.|[^\\\]])*)\])?(\{[^}]*\})?[ \t]*$/

/** The directives in a body, outside fenced code, with their 1-based line. */
export function directivesOf(body) {
	const out = []
	let fence = null
	body.split('\n').forEach((line, i) => {
		const f = /^(`{3,}|~{3,})/.exec(line)
		if (f && (!fence || line.startsWith(fence))) fence = fence ? null : f[1]
		if (fence) return
		const m = DIRECTIVE_LINE.exec(line)
		if (m) out.push({ name: m[1], label: m[2] ?? '', attributes: m[3] ?? null, line: i + 1 })
	})
	return out
}

const LANG = { '.ts': 'ts', '.js': 'js', '.mjs': 'js', '.svelte': 'svelte', '.css': 'css', '.json': 'json', '.html': 'html', '.md': 'md', '.sh': 'sh' }

/** Drops the indent every non-empty line shares. */
const dedent = (lines) => {
	const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)[0].length))
	return lines.map((l) => l.slice(Number.isFinite(indent) ? indent : 0))
}
const REGION = /#region\s+([\w-]+)/
const END_REGION = /#endregion\b/

/** Whether git leaves a file out of the repo (`.env`, build output): a page never shows one. */
const ignored = (path) => spawnSync('git', ['check-ignore', '-q', '--', path], { cwd: REPO }).status === 0

/**
 * What `::file[path#region]` shows: the file (from the repo's root) or the lines between its
 * `#region name` and `#endregion` comments, without the region comments. Throws when either is missing.
 */
export function fileRegion(label) {
	const [path, region] = label.split('#')
	const full = join(REPO, path)
	if (!path || !full.startsWith(REPO) || !existsSync(full) || ignored(path)) throw new Error(`::file names ${path}, which isn't a file in the repo`)
	const lines = readFileSync(full, 'utf8').replace(/\n$/, '').split('\n')
	let picked
	if (region) {
		const start = lines.findIndex((l) => REGION.exec(l)?.[1] === region)
		if (start < 0) throw new Error(`::file names #${region}, which isn't a region in ${path}`)
		const end = lines.findIndex((l, i) => i > start && END_REGION.test(l))
		picked = lines.slice(start + 1, end < 0 ? lines.length : end)
	} else picked = lines
	const code = dedent(picked.filter((l) => !REGION.test(l) && !END_REGION.test(l))).join('\n')
	return { path, region: region ?? null, lang: LANG[extname(path)] ?? '', code }
}

let examples = null
/** `part:button` → its catalog example file, or null. */
export function exampleFile(label) {
	examples ??= exampleFiles(REPO)
	return examples.get(label) ?? null
}

/**
 * Why a catalog example can't show in a docs page, or null when it can. One that reads the
 * catalog's own check results (`checks.svelte.ts`, from its dev server's `virtual:code-checks`)
 * draws only in the catalog.
 */
export function exampleBlocker(file) {
	return /from ['"]\.\.\/\.\.\/checks\.svelte['"]/.test(readFileSync(join(REPO, file), 'utf8')) ? 'it reads the catalog’s check results, which only the catalog’s dev server has' : null
}

/** The code and examples a body's directives show, by label, for the docs app. */
export function resolveDirectives(body) {
	const files = {}
	const exampleCode = {}
	const props = {}
	const errors = []
	for (const d of directivesOf(body)) {
		try {
			if (d.name === 'file') files[d.label] = fileRegion(d.label)
			else if (d.name === 'props') props[d.label] = propsOf(d.label)
			else if (d.name === 'example') {
				const file = exampleFile(d.label)
				if (!file) throw new Error(`::example names ${d.label}, which has no catalog example`)
				const blocker = exampleBlocker(file)
				if (blocker) throw new Error(`::example[${d.label}] can't show in the docs: ${blocker}`)
				exampleCode[d.label] = { file, code: readFileSync(join(REPO, file), 'utf8').trimEnd() }
			} else throw new Error(`::${d.name} isn't a docs directive (::file, ::example, ::props)`)
		} catch (e) {
			errors.push({ line: d.line, message: e.message })
		}
	}
	return { files, examples: exampleCode, props, errors }
}

/**
 * A page's Markdown on its own: its title, then the body with each `::file` and `::example` as a
 * fenced block of its code and each `::props` as its tables. What Copy page, `<page>.md` and
 * llms-full.txt give an agent.
 */
export function standalone(page) {
	const { files, examples: ex, props } = resolveDirectives(page.body)
	const fence = (lang, code, note) => `${note}\n\n\`\`\`${lang}\n${code}\n\`\`\``
	const body = page.body
		.split('\n')
		.map((line) => {
			const m = DIRECTIVE_LINE.exec(line)
			if (m?.[1] === 'file' && files[m[2]]) return fence(files[m[2]].lang, files[m[2]].code, `From \`${m[2]}\`:`)
			if (m?.[1] === 'example' && ex[m[2]]) return fence('svelte', ex[m[2]].code, `The catalog's example for ${m[2]} (\`${ex[m[2]].file}\`):`)
			if (m?.[1] === 'props' && props[m[2]]) return propsMarkdown(props[m[2]])
			return line
		})
		.join('\n')
	const summary = page.meta.summary ? `\n\n> ${page.meta.summary}` : ''
	return `# ${page.meta.title ?? page.id}${summary}\n\n${body.trim()}\n`
}

// ── Links ────────────────────────────────────────────────────────────────────────────────────

/** A link in Markdown (not a picture), outside code. */
export function linksOf(body) {
	const out = []
	let fence = null
	body.split('\n').forEach((line, i) => {
		const f = /^(`{3,}|~{3,})/.exec(line)
		if (f && (!fence || line.startsWith(fence))) fence = fence ? null : f[1]
		if (fence) return
		const text = line.replace(/`[^`]*`/g, '')
		for (const m of text.matchAll(/(!?)\[(?:[^\]\\]|\\.)*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) out.push({ href: m[2], image: m[1] === '!', line: i + 1 })
	})
	return out
}

/**
 * Where a link written in a page's Markdown goes: another docs page's address (`quick-start.md`,
 * `../guides/x.md#a`), a repo file on GitHub (`../../packages/ui/COMPONENTS.md`), or the link as
 * written (a full address, `#anchor`). `target` is the repo path it names, for the checks.
 */
export function resolveLink(href, fromFile, nav = readNav(), base = BASE) {
	if (/^[a-z][\w+.-]*:/i.test(href) || href.startsWith('#') || href.startsWith('/')) return { href, target: null, page: null }
	const [path, hash] = href.split('#')
	const target = normalize(join(dirname(fromFile), decodeURIComponent(path))).replace(/\\/g, '/')
	const anchor = hash ? `#${hash}` : ''
	// A link to the file a generated page is built from (COMPONENTS.md, design-rules.md) goes to that page, and stays a working link on GitHub.
	const listed = (id) => navIds(nav).some((p) => p.id === id)
	let page = /^docs\/(.+)\.md$/.exec(target)?.[1] ?? null
	if (!page || !listed(page)) page = BUILT_FROM[target] ?? null
	if (page && listed(page)) return { href: pageHref(page, nav, base) + anchor, target, page, anchor: hash ?? null }
	return { href: `${REPO_URL}/blob/main/${target}${anchor}`, target, page: null, anchor: hash ?? null }
}

/** The generated page a file is shown as, when it's one page's only source (COMPONENTS.md, design-rules.md, design-tokens.md). */
const BUILT_FROM = { 'packages/ui/COMPONENTS.md': 'components/all', 'docs/design-rules.md': 'design-system/design-rules', 'docs/design-tokens.md': 'design-system/tokens' }

/** A heading's anchor: lower case, words joined by `-` (GitHub's way, so a link works there too). */
export const slug = (text) =>
	text
		.toLowerCase()
		.replace(/[`*_~]/g, '')
		.replace(/[^\p{L}\p{N}\s-]/gu, '')
		.trim()
		.replace(/\s/g, '-')

/** The anchors a body's headings give. */
export const anchorsOf = (body) => body.split('\n').flatMap((l) => (/^#{1,6}\s+(.*?)\s*$/.exec(l) ? [slug(/^#{1,6}\s+(.*?)\s*$/.exec(l)[1])] : []))

// ── Pictures ─────────────────────────────────────────────────────────────────────────────────

/** Pictures pasted into a page go in `docs/images/<page id>/`. */
export const imageDir = (id) => `docs/images/${id}`

/** A picture's address as a page's Markdown keeps it: relative to the page's file. */
export const imageSrc = (id, name) => relative(dirname(pageFile(id)), `${imageDir(id)}/${name}`).replace(/\\/g, '/')

/** A picture's stored address (relative to a page in a docs folder) as the served one. */
export const imageUrl = (src, base = BASE) => {
	const m = /^(?:\.\.\/)+(images\/.+)$/.exec(src)
	return m ? `${base}${m[1]}` : src
}

// ── All components ───────────────────────────────────────────────────────────────────────────

/** COMPONENTS.md as groups of rows: the names in a row's first column, its import and what it's for. */
export function readComponents() {
	const text = readFileSync(join(REPO, 'packages/ui/COMPONENTS.md'), 'utf8')
	const groups = []
	for (const line of text.split('\n')) {
		const h = /^## (.+)$/.exec(line)
		if (h) groups.push({ title: h[1], rows: [] })
		const row = /^\| (`.+?) \| (.*?) \| (.*) \|$/.exec(line)
		if (!row || !groups.length) continue
		const names = [...row[1].matchAll(/`(?:type )?([\w.]+)`/g)].map((m) => m[1])
		groups.at(-1).rows.push({ names, first: row[1], import: row[2], use: row[3] })
	}
	return groups.filter((g) => g.rows.length)
}

/** Every page's `parts:`, as part name → the pages that explain it. */
export function partPages(nav = readNav()) {
	const out = new Map()
	for (const { id } of navIds(nav)) {
		if (generatedOf(id)) continue
		const page = readPage(id)
		for (const part of [page?.meta.parts ?? []].flat()) out.set(part, [...(out.get(part) ?? []), id])
	}
	return out
}

/** The catalog's part entries by name (`DesktopShell` → `part:desktopshell`), from its built data. */
function catalogParts() {
	const file = join(REPO, 'apps/catalog/src/data/catalog.json')
	if (!existsSync(file)) return new Map()
	const entries = JSON.parse(readFileSync(file, 'utf8')).entries ?? []
	return new Map(entries.filter((e) => e.kind === 'part').map((e) => [e.name, e.id]))
}

/** The All components page's body: a table per COMPONENTS.md group, with links to a part's guide page and catalog entry. */
function componentsBody() {
	const nav = readNav()
	const guides = partPages(nav)
	const inCatalog = catalogParts()
	const pageOfRow = componentPages().byRow
	const out = [
		`Every part \`@parasolui/ui\` exports, from [COMPONENTS.md](../../packages/ui/COMPONENTS.md). A component's row links to its page, and a helper's to the page of the component it belongs to. The rules, tokens and themes are under [Design](../design-system/design-rules.md); \`npm run catalog -- find <name>\` looks up any of them in a terminal.`,
	]
	for (const group of readComponents()) {
		out.push(`## ${group.title}`, '| Part | Import | Use it for |\n|---|---|---|')
		const rows = group.rows.map((row) => {
			const own = pageOfRow.get(rowKey(row))
			const guide = row.names.map((n) => guides.get(n)?.[0]).find(Boolean)
			const id = row.names.map((n) => inCatalog.get(n)).find(Boolean)
			const entry = () => CATALOG_URL && id && `[Catalog](${CATALOG_URL}#/${id.replace(':', '/')})`
			const more = [own && `[Page](${relative('docs/components', pageFile(own.id))})`, guide && `[Guide](${relative('docs/components', pageFile(guide))})`, entry()].filter(Boolean)
			// COMPONENTS.md's own links are relative to packages/ui.
			return `| ${row.first}${more.length ? ` (${more.join(', ')})` : ''} | ${row.import} | ${row.use.replaceAll('](./', '](../../packages/ui/')} |`
		})
		out[out.length - 1] += `\n${rows.join('\n')}`
	}
	return `${out.join('\n\n')}\n`
}

function generatedBody(id) {
	if (id === 'components/all') return componentsBody()
	return designBody(id) ?? ''
}

// ── Component pages ──────────────────────────────────────────────────────────────────────────

export const COMPONENTS_FILE = 'packages/ui/COMPONENTS.md'
/** The generated props data (`npm run props`, apps/docs/scripts/props.mjs): index.json and a file per component. */
export const PROPS_DIR = 'apps/docs/src/props'
/**
 * Events and snippets in a component's API Reference: rows in its props table, marked with their
 * kind (false), or tables of their own after it, as Bits UI has them (true). Thomas's open pick:
 * parasolui-design/props-tables.
 */
export const SPLIT_KINDS = false
/** Packages whose components get a page even when COMPONENTS.md has no row for them, and the group it goes in. */
const EXTRA_GROUPS = [
	['@parasolui/views', 'Data views'],
	['@parasolui/formula', 'Data views'],
	['@parasolui/editor', 'Page editor'],
]

const mtime = (file) => (existsSync(join(REPO, file)) ? statSync(join(REPO, file)).mtimeMs : 0)

/** `DesktopShell` → `desktop-shell`, `XYPad` → `xy-pad`: a component page's slug. */
export const kebab = (name) =>
	name
		.replace(/([a-z0-9])([A-Z])/g, '$1-$2')
		.replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
		.toLowerCase()

/** A COMPONENTS.md row's key in `componentPages().byRow`: its names and import, which a fresh read gives again. */
export const rowKey = (row) => `${row.first} | ${row.import}`

/** The entries a COMPONENTS.md row's Import column names. */
const entriesOf = (row) => [...row.import.matchAll(/`(@parasolui\/[^`]+)`/g)].map((m) => m[1])

/** Markdown as one line of plain text: links as their text, no code marks. */
const plain = (md) => md.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/`/g, '')

/** Text up to its first sentence's end, and the rest. */
function firstSentence(text) {
	const m = /^([\s\S]+?[.!?])(?:\s+(?=[A-Z`*[(])|$)/.exec(text)
	return m ? [m[1], text.slice(m[0].length).trim()] : [text, '']
}

/** A Svelte file's opening comment, as one line. */
function fileComment(file) {
	const path = join(REPO, file)
	if (!existsSync(path)) return ''
	const m = /^\s*<!--([\s\S]*?)-->/.exec(readFileSync(path, 'utf8'))
	return m ? m[1].replace(/\s+/g, ' ').trim() : ''
}

/** The design rules' headings in docs/design-rules.md, by number: `## 57. Name` → its name and anchor. */
function designRules() {
	const out = new Map()
	const path = join(REPO, 'docs/design-rules.md')
	if (!existsSync(path)) return out
	for (const m of readFileSync(path, 'utf8').matchAll(/^## (\d+)\. (.+)$/gm)) out.set(Number(m[1]), { name: m[2].trim(), anchor: slug(`${m[1]}. ${m[2].trim()}`) })
	return out
}

/** The rule numbers a text mentions: "rule 57", "rules 80 and 115", "(rules 12, 14)". */
const rulesIn = (text) => [...text.matchAll(/\brules?\s+(\d+(?:\s*(?:,|and|or|&)\s*\d+)*)/gi)].flatMap((m) => m[1].match(/\d+/g).map(Number))

const readPropsIndex = () => JSON.parse(readFileSync(join(REPO, PROPS_DIR, 'index.json'), 'utf8'))

/**
 * Where a `::props` label's data is: `Button`, `Dialog.Content` (a namespace's part), or
 * `@parasolui/ui/calendar#Header` when the name alone is several components'. The file under
 * PROPS_DIR, or an error saying why not.
 */
function findProps(label, index = readPropsIndex()) {
	const [entryPart, namePart] = label.includes('#') ? label.split('#') : [null, label]
	const [ns, sub] = namePart.includes('.') ? namePart.split('.') : [null, namePart]
	const found = new Set()
	for (const [entry, names] of Object.entries(index)) {
		if (entryPart && entry !== entryPart) continue
		if (ns && !names[ns]) continue
		if (names[sub]) found.add(names[sub])
	}
	if (!found.size) throw new Error(`::props names ${label}, which isn't a component in ${PROPS_DIR}/index.json`)
	if (found.size > 1) throw new Error(`::props names ${label}, which is ${found.size} components: write it as <import path>#${sub}`)
	return [...found][0]
}

/**
 * What a `::props[label]` shows: the component's source file, its tables (a props table, then an
 * events and a snippets table when SPLIT_KINDS is on) and the types it also takes the props of.
 */
export function propsOf(label) {
	const file = findProps(label)
	const data = JSON.parse(readFileSync(join(REPO, PROPS_DIR, file), 'utf8'))
	const order = { prop: 0, event: 1, snippet: 2 }
	const rows = [...data.props].sort((a, b) => order[a.kind] - order[b.kind])
	const tables = SPLIT_KINDS
		? [
				{ kind: 'prop', title: null, rows: rows.filter((p) => p.kind === 'prop') },
				{ kind: 'event', title: 'Events', rows: rows.filter((p) => p.kind === 'event') },
				{ kind: 'snippet', title: 'Snippets', rows: rows.filter((p) => p.kind === 'snippet') },
			].filter((t, i) => i === 0 || t.rows.length)
		: [{ kind: null, title: null, rows }]
	return { label, data: `${PROPS_DIR}/${file}`, source: data.file, tables, extends: data.extends ?? [] }
}

/** A props table's first column's heading. */
const PROPS_COLUMN = { prop: 'Prop', event: 'Event', snippet: 'Snippet' }
/** The marks beside a prop's name. */
const propMarks = (p, table) => [p.required && 'Required', p.bindable && 'Bindable', p.deprecated && 'Deprecated', !table.kind && p.kind !== 'prop' && PROPS_COLUMN[p.kind]].filter(Boolean)

/** A `::props` as Markdown tables, for the page's standalone Markdown. */
export function propsMarkdown(props) {
	const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ')
	const out = []
	for (const t of props.tables) {
		if (t.title) out.push(`**${t.title}**`)
		if (!t.rows.length) {
			out.push('No props of its own.')
			continue
		}
		const head = t.kind === 'prop' || !t.kind ? ['Default'] : []
		out.push(`| ${PROPS_COLUMN[t.kind ?? 'prop']} | Type | ${head.map((h) => `${h} | `).join('')}Description |\n|---|---|${head.map(() => '---|').join('')}---|`)
		out[out.length - 1] += `\n${t.rows
			.map((p) => {
				const marks = propMarks(p, t).map((m) => ` (${m.toLowerCase()})`).join('')
				const def = head.length ? `${p.default ? `\`${cell(p.default)}\`` : ''} | ` : ''
				return `| \`${p.name}\`${marks} | \`${cell(p.type)}\` | ${def}${cell(p.description)} |`
			})
			.join('\n')}`
	}
	if (props.extends.length) out.push(`Also takes the props of ${props.extends.map((e) => `\`${e}\``).join(', ')}.`)
	return out.join('\n\n')
}

let pagesCache = null

/**
 * The component pages, from COMPONENTS.md and the generated props data. The rules:
 *
 * - A row is a component's row when one of its names is a component (a `.svelte` file the props
 *   data has, under the row's import path; `Dialog.Content` is the dialog entry's `Content`). Its
 *   page shows a props table for each of them, in the row's order.
 * - The page's slug is its first component's name in kebab case (`TableOfContentsMenu` →
 *   `table-of-contents-menu`, `Dialog` → `dialog`), at `components/<slug>`; its title is that name.
 * - A row with no component (helpers: `buttonVariants`, `BAR_STEP`) shows on the page of the
 *   nearest component row above it in its section that shares an import path (else the nearest
 *   below), under Helpers. With none, it's only on All components.
 * - A component of @parasolui/views, formula or editor with no row gets a page too (EXTRA_GROUPS),
 *   summed up from its file's opening comment.
 * - The nav lists the pages under Components, a group per COMPONENTS.md section.
 */
export function componentPages() {
	const key = [COMPONENTS_FILE, `${PROPS_DIR}/index.json`, 'apps/catalog/src/data/catalog.json', 'docs/design-rules.md'].map(mtime).join()
	if (pagesCache?.key === key) return pagesCache.value
	const index = readPropsIndex()
	const claimed = new Set()
	const groups = []
	const byRow = new Map()
	const errors = []
	for (const group of readComponents()) {
		const pages = []
		const waiting = []
		for (const row of group.rows) {
			const entries = entriesOf(row)
			const components = []
			for (const name of row.names) {
				const [ns, sub] = name.includes('.') ? name.split('.') : [null, name]
				const entry = entries.find((e) => index[e]?.[sub] && (!ns || index[e][ns]))
				const file = entry && index[entry][sub]
				// A part two rows share (Sheet's Trigger is Dialog's) shows on both pages; one file twice in a row (an alias) once.
				if (!file || components.some((c) => c.file === file)) continue
				claimed.add(file)
				components.push({ name, entry, file })
			}
			if (components.length) {
				const page = { id: `components/${kebab(components[0].name)}`, title: components[0].name, group: group.title, use: row.use, rows: [row], helpers: [], components }
				pages.push(page)
				byRow.set(rowKey(row), page)
			} else waiting.push({ row, entries, after: pages.length })
		}
		// A helper goes with the nearest component above it that shares an import path, else the nearest below.
		for (const { row, entries, after } of waiting) {
			const shares = (p) => p.components.some((c) => entries.includes(c.entry))
			const owner = pages.slice(0, after).reverse().find(shares) ?? pages.slice(after).find(shares)
			if (!owner) continue
			owner.helpers.push(row)
			byRow.set(rowKey(row), owner)
		}
		groups.push({ title: group.title, pages })
	}
	for (const [prefix, title] of EXTRA_GROUPS) {
		let group = groups.find((g) => g.title === title)
		if (!group) groups.push((group = { title, pages: [] }))
		for (const [entry, names] of Object.entries(index)) {
			if (entry !== prefix && !entry.startsWith(`${prefix}/`)) continue
			for (const [name, file] of Object.entries(names)) {
				if (!/^[A-Z]/.test(name) || name === 'Root' || claimed.has(file)) continue
				claimed.add(file)
				const source = JSON.parse(readFileSync(join(REPO, PROPS_DIR, file), 'utf8')).file
				group.pages.push({ id: `components/${kebab(name)}`, title: name, group: title, use: fileComment(source), rows: [], helpers: [], components: [{ name, entry, file }] })
			}
		}
	}
	const byId = new Map()
	for (const page of groups.flatMap((g) => g.pages)) {
		if (byId.has(page.id)) errors.push(`${page.title} and ${byId.get(page.id).title} both make ${page.id}`)
		byId.set(page.id, page)
	}
	const value = { groups: groups.filter((g) => g.pages.length), byId, byRow, errors }
	pagesCache = { key, value }
	return value
}

/** `Button` when the name alone finds it, else `@parasolui/ui/calendar#Header`. */
function propsLabel(component, index) {
	try {
		findProps(component.name, index)
		return component.name
	} catch {
		return `${component.entry}#${component.name.split('.').at(-1)}`
	}
}

/** The import a page shows: a namespace's `* as`, or its components by name, per import path. */
function importCode(page) {
	const byEntry = new Map()
	for (const c of page.components) byEntry.set(c.entry, [...(byEntry.get(c.entry) ?? []), c.name])
	return [...byEntry]
		.map(([entry, names]) => {
			const ns = names.find((n) => n.includes('.'))?.split('.')[0]
			if (ns) return `import * as ${ns} from '${entry}'`
			return `import { ${names.join(', ')} } from '${entry}'`
		})
		.join('\n')
}

/**
 * A component's page. Its body: what it's for (COMPONENTS.md's "Use it for", whose first sentence
 * is the summary), the import, the catalog's examples, its helpers, the design rules its text
 * names, then API Reference with a `::props` per component.
 *
 * A hand-written `docs/components/<slug>.md` extends it: its front matter's title and summary
 * win, and its body goes after the import. A body with its own `::example` replaces Examples; one
 * with its own `::props` replaces API Reference. A body that isn't `status: ready` shows on the
 * dev server only, as a draft page's would.
 */
function componentPage(page, dev) {
	const index = readPropsIndex()
	const file = `docs/${page.id}.md`
	const hand = existsSync(join(REPO, file)) ? splitPage(readFileSync(join(REPO, file), 'utf8')) : null
	const handShown = hand && (dev || hand.meta.status === 'ready')
	const own = handShown ? hand.body.trim() : ''
	const handDirectives = new Set(directivesOf(own).map((d) => d.name))
	const fromPackage = (md) => md.replaceAll('](./', '](../../packages/ui/')
	const [summary, rest] = firstSentence(page.use)
	const out = []
	if (rest) out.push(fromPackage(rest))
	out.push('## Import', `\`\`\`ts\n${importCode(page)}\n\`\`\``)
	if (own) out.push(own)
	if (!handDirectives.has('example')) {
		const inCatalog = catalogParts()
		const seen = new Set()
		const labels = []
		for (const name of [...page.components.map((c) => c.name), ...page.rows.concat(page.helpers).flatMap((r) => r.names)]) {
			const label = inCatalog.get(name)
			const example = label && exampleFile(label)
			if (!example || seen.has(example)) continue
			seen.add(example)
			labels.push(label)
		}
		if (labels.length) out.push(labels.length > 1 ? '## Examples' : '## Example', ...labels.map((l) => `::example[${l}]`))
	}
	if (page.helpers.length) {
		out.push('## Helpers', `Exported beside ${page.title} from the same path.`)
		out.push(`| Export | Use it for |\n|---|---|\n${page.helpers.map((r) => `| ${r.first} | ${fromPackage(r.use)} |`).join('\n')}`)
	}
	const rules = designRules()
	const numbers = [...new Set(rulesIn([page.use, ...page.helpers.map((r) => r.use)].join(' ')))].filter((n) => rules.has(n)).sort((a, b) => a - b)
	if (numbers.length) out.push('## Design rules', numbers.map((n) => `- [Rule ${n}: ${plain(rules.get(n).name)}](../design-rules.md#${rules.get(n).anchor})`).join('\n'))
	if (!handDirectives.has('props')) {
		out.push('## API Reference')
		for (const c of page.components) out.push(`### ${c.name}`, `::props[${propsLabel(c, index)}]`)
	}
	const meta = { title: page.title, summary: plain(summary), status: 'ready' }
	if (handShown) for (const field of ['title', 'summary']) if (hand.meta[field]) meta[field] = hand.meta[field]
	return { id: page.id, file: null, head: '', meta, body: `${out.join('\n\n')}\n`, generated: COMPONENTS_FILE, extension: hand ? file : null }
}

// ── llms.txt ─────────────────────────────────────────────────────────────────────────────────

/** llms.txt: the docs' pages in nav order, each a link to its Markdown with its summary. */
export function llmsTxt({ dev = false, site = SITE_URL, base = BASE } = {}) {
	const nav = readNav()
	const out = ['# Parasol UI', '', '> A kit for polished desktop-style web apps on Svelte 5: a shell, lists, data views, a page editor, menus and the rules that keep them consistent.', '']
	out.push(`Every page below is Markdown. All of them in one file: ${site}${base}llms-full.txt`, '')
	for (const section of nav.sections) {
		const pages = pagesIn(section.pages).map((id) => readPage(id, { dev })).filter((p) => p && shown(p, dev))
		if (!pages.length) continue
		out.push(`## ${section.title}`, '')
		for (const p of pages) out.push(`- [${p.meta.title}](${site}${base}${p.id}.md)${p.meta.summary ? `: ${p.meta.summary}` : ''}`)
		out.push('')
	}
	out.push('## Reference', '')
	out.push(`- [COMPONENTS.md](${REPO_URL}/blob/main/packages/ui/COMPONENTS.md): every part the kit exports and what to use it for`)
	out.push(`- [Design rules](${REPO_URL}/blob/main/docs/design-rules.md): the rules every screen follows`)
	out.push(`- [Import paths](${REPO_URL}/blob/main/packages/ui/ENTRIES.md): what each \`@parasolui/ui\` path exports`)
	return `${out.join('\n')}\n`
}

/**
 * index.md: where a coding agent starts (PostShiba's "For agents"). What to read first, then
 * llms.txt's list of every page. Built from nav.json and each page's front matter with every build,
 * so the list can't go stale; the words above it are this function's, which a PR that changes how
 * the docs are read keeps current (AGENTS.md).
 */
export function agentsIndex({ dev = false, site = SITE_URL, base = BASE } = {}) {
	const pages = new Set(navIds().map((p) => p.id).filter((id) => {
		const page = readPage(id)
		return page && shown(page, dev)
	}))
	const md = (id) => `${site}${base}${id}.md`
	const out = ['# Parasol UI docs, for agents', '', '> Parasol UI is a kit for polished desktop-style web apps on Svelte 5. Build with its parts and follow its design rules rather than writing your own.', '']
	out.push('## Start here', '')
	// The pages an agent reads first, each with its own summary, if they're built.
	for (const id of ['start/build-with-an-agent', 'start/quick-start', 'start/project-setup']) {
		const page = pages.has(id) && readPage(id)
		if (page) out.push(`- [${page.meta.title}](${md(id)})${page.meta.summary ? `: ${page.meta.summary}` : ''}`)
	}
	out.push(`- [COMPONENTS.md](${REPO_URL}/blob/main/packages/ui/COMPONENTS.md): every part the kit exports and what it's for. Look here before writing a part of your own.`)
	out.push(`- [Design rules](${REPO_URL}/blob/main/docs/design-rules.md): the rules every screen follows. \`npx parasol-check\` checks an app against them.`)
	out.push('')
	out.push('## Reading these docs', '')
	out.push(`- Every page is Markdown at its address with \`.md\` on the end, as listed below.`)
	out.push(`- Every page in one file: ${site}${base}llms-full.txt`)
	out.push(`- The kit's source, its examples and their tests: ${REPO_URL}`)
	out.push('')
	// llms.txt after its own title and summary: a section per nav section, then the reference files.
	const list = llmsTxt({ dev, site, base }).split('\n')
	out.push(...list.slice(list.findIndex((l) => l.startsWith('## '))))
	return `${out.join('\n').trimEnd()}\n`
}

/** llms-full.txt: every page's standalone Markdown, in nav order. */
export function llmsFull({ dev = false } = {}) {
	return navIds()
		.map(({ id }) => readPage(id, { dev }))
		.filter((p) => p && shown(p, dev))
		.map(standalone)
		.join('\n---\n\n')
}

// ── Search ───────────────────────────────────────────────────────────────────────────────────

/** Markdown as plain text for search: no fences, marks, links' addresses, tables' rules or directives. */
const plainText = (md) =>
	md
		.replace(/^```.*$/gm, '')
		.replace(/^::\w+\[[^\]]*\]\s*$/gm, '')
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/^\s*\|?[-:| ]+\|?\s*$/gm, '')
		.replace(/^>\s?(\[![A-Z]+\])?/gm, '')
		.replace(/^#{1,6}\s+/gm, '')
		.replace(/^\s*(?:[-*+]|\d+\.)\s+(?:\[[ x]\]\s+)?/gm, '')
		.replace(/[*_`|]/g, ' ')
		.replace(/[ \t]+/g, ' ')
		.replace(/\n{2,}/g, '\n')
		.trim()

/**
 * The search index the docs' command palette reads (`search.json`): each shown page in nav order
 * with its section, address, summary, headings and text.
 */
export function searchIndex({ dev = false, base = BASE } = {}) {
	const nav = readNav()
	return navIds(nav)
		.map(({ id, section }) => ({ id, section, page: readPage(id, { dev }) }))
		.filter(({ page }) => page && shown(page, dev))
		.map(({ id, section, page }) => ({
			id,
			section,
			title: page.meta.title ?? id,
			summary: page.meta.summary ?? '',
			href: pageHref(id, nav, base),
			headings: [...page.body.matchAll(/^(#{2,3})\s+(.+)$/gm)].map((m) => ({ text: m[2].trim(), id: slug(m[2].trim()) })),
			text: plainText(page.body),
		}))
}
