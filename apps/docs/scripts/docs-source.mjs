/**
 * The docs as files: `docs/nav.json`, each page's Markdown and front matter, the code a `::file`
 * shows, the catalog example a `::example` embeds, and the pages built from other files (All
 * components, from packages/ui/COMPONENTS.md). Plain Node with no Markdown parser, so the Vite
 * plugin, `check:docs`, the llms.txt build and the tests all read the docs the same way.
 *
 * A page's id is its path under docs/ without `.md` (`start/quick-start`). The first page in the
 * nav is the docs' home; every other page is at `<base><id>/`.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, extname, join, normalize, relative, resolve } from 'node:path'
import { exampleFiles } from '../../catalog/scripts/examples.mjs'

// From the file's own folder: under a test's jsdom, import.meta.url isn't a file: address.
export const REPO = resolve(import.meta.dirname, '../../..') + '/'
export const DOCS = join(REPO, 'docs')
export const REPO_URL = process.env.DOCS_REPO_URL ?? 'https://github.com/TomFrankly/parasolui'
/** Where the docs are served, with its trailing slash (`DOCS_BASE=/ npm run build -w docs` for a root). */
export const BASE = process.env.DOCS_BASE ?? '/docs/'
/** The catalog's address, for "Catalog" links (`<url>#/part/button`): served beside the docs, at the site's /catalog/. */
export const CATALOG_URL = process.env.DOCS_CATALOG_URL ?? '/catalog/'
/** The site's home page (the landing page), which the docs sit under. */
export const HOME_URL = process.env.DOCS_HOME_URL ?? '/'
/** The demo app (the bench), the header's Demo link: served beside the docs, at the site's /demo/. */
export const DEMO_URL = process.env.DOCS_DEMO_URL ?? '/demo/'
/** The site's own address, for llms.txt's absolute links. */
export const SITE_URL = process.env.DOCS_SITE_URL ?? 'https://parasolui.thomasjfrank.com'

/** Front matter fields a page may have. */
export const FIELDS = ['title', 'summary', 'parts', 'code', 'status']
export const STATUSES = ['ready', 'draft', 'stub']

/** Pages that come from another file, by id: written here, never by hand. */
export const GENERATED = {
	'components/all': { title: 'All components', summary: 'Every part the kit exports, what it is for, and where to read more.', from: 'packages/ui/COMPONENTS.md' },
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

/**
 * A file as its front matter (`head`, kept byte for byte, with the blank line after it), its fields
 * and its body. A save writes `head` back as it was and the editor's Markdown after it.
 */
export function splitPage(text) {
	const m = /^---\n([\s\S]*?)\n---\n(?:\n)?/.exec(text)
	if (!m) return { head: '', meta: {}, body: text }
	return { head: m[0], meta: parseMeta(m[1]), body: text.slice(m[0].length) }
}

export const readNav = () => JSON.parse(readFileSync(join(DOCS, 'nav.json'), 'utf8'))

/**
 * A section's entries as a list of page ids, in order. An entry is a page's id, or a group of pages
 * (`{ "group": "Shell", "pages": [...] }`), which the nav draws as a row that folds them, as
 * Mintlify's does; groups can hold groups.
 */
export const pagesIn = (entries) => entries.flatMap((e) => (typeof e === 'string' ? [e] : pagesIn(e.pages ?? [])))

/** The nav as a list: each page's id with its section, in order. */
export const navIds = (nav = readNav()) => nav.sections.flatMap((s) => pagesIn(s.pages).map((id) => ({ id, section: s.title })))

export const pageFile = (id) => `docs/${id}.md`

/** A page as the docs app needs it, or null when its file is missing. */
export function readPage(id) {
	const generated = GENERATED[id]
	if (generated) return { id, file: null, head: '', meta: { title: generated.title, summary: generated.summary, status: 'ready' }, body: generatedBody(id), generated: generated.from }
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

/**
 * What `::file[path#region]` shows: the file (from the repo's root) or the lines between its
 * `#region name` and `#endregion` comments, without the region comments. Throws when either is missing.
 */
export function fileRegion(label) {
	const [path, region] = label.split('#')
	const full = join(REPO, path)
	if (!path || normalize(full) !== full || !full.startsWith(REPO) || !existsSync(full)) throw new Error(`::file names ${path}, which isn't a file in the repo`)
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

/** The code and examples a body's directives show, by label, for the docs app. */
export function resolveDirectives(body) {
	const files = {}
	const exampleCode = {}
	const errors = []
	for (const d of directivesOf(body)) {
		try {
			if (d.name === 'file') files[d.label] = fileRegion(d.label)
			else if (d.name === 'example') {
				const file = exampleFile(d.label)
				if (!file) throw new Error(`::example names ${d.label}, which has no catalog example`)
				exampleCode[d.label] = { file, code: readFileSync(join(REPO, file), 'utf8').trimEnd() }
			} else throw new Error(`::${d.name} isn't a docs directive (::file, ::example)`)
		} catch (e) {
			errors.push({ line: d.line, message: e.message })
		}
	}
	return { files, examples: exampleCode, errors }
}

/**
 * A page's Markdown on its own: its title, then the body with each `::file` and `::example` as a
 * fenced block of its code. What Copy page, `<page>.md` and llms-full.txt give an agent.
 */
export function standalone(page) {
	const { files, examples: ex } = resolveDirectives(page.body)
	const fence = (lang, code, note) => `${note}\n\n\`\`\`${lang}\n${code}\n\`\`\``
	const body = page.body
		.split('\n')
		.map((line) => {
			const m = DIRECTIVE_LINE.exec(line)
			if (m?.[1] === 'file' && files[m[2]]) return fence(files[m[2]].lang, files[m[2]].code, `From \`${m[2]}\`:`)
			if (m?.[1] === 'example' && ex[m[2]]) return fence('svelte', ex[m[2]].code, `The catalog's example for ${m[2]} (\`${ex[m[2]].file}\`):`)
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
	// A link to the file a generated page is built from (COMPONENTS.md) goes to that page, and stays a working link on GitHub.
	const page = /^docs\/(.+)\.md$/.exec(target)?.[1] ?? Object.keys(GENERATED).find((id) => GENERATED[id].from === target) ?? null
	if (page && navIds(nav).some((p) => p.id === page)) return { href: pageHref(page, nav, base) + anchor, target, page, anchor: hash ?? null }
	return { href: `${REPO_URL}/blob/main/${target}${anchor}`, target, page: null, anchor: hash ?? null }
}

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
		if (GENERATED[id]) continue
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
	const out = [
		`Every part \`@parasolui/ui\` exports, from [COMPONENTS.md](../../packages/ui/COMPONENTS.md). A part with a page of its own links to it. Look up any part, rule or token in the catalog (\`npm run dev\`, or \`npm run catalog -- find <name>\` in a terminal).`,
	]
	for (const group of readComponents()) {
		out.push(`## ${group.title}`, '| Part | Import | Use it for |\n|---|---|---|')
		const rows = group.rows.map((row) => {
			const guide = row.names.map((n) => guides.get(n)?.[0]).find(Boolean)
			const id = row.names.map((n) => inCatalog.get(n)).find(Boolean)
			const entry = () => CATALOG_URL && id && `[Catalog](${CATALOG_URL}#/${id.replace(':', '/')})`
			const more = [guide && `[Guide](${relative('docs/components', pageFile(guide))})`, entry()].filter(Boolean)
			// COMPONENTS.md's own links are relative to packages/ui.
			return `| ${row.first}${more.length ? ` (${more.join(', ')})` : ''} | ${row.import} | ${row.use.replaceAll('](./', '](../../packages/ui/')} |`
		})
		out[out.length - 1] += `\n${rows.join('\n')}`
	}
	return `${out.join('\n\n')}\n`
}

function generatedBody(id) {
	if (id === 'components/all') return componentsBody()
	return ''
}

// ── llms.txt ─────────────────────────────────────────────────────────────────────────────────

/** llms.txt: the docs' pages in nav order, each a link to its Markdown with its summary. */
export function llmsTxt({ dev = false, site = SITE_URL, base = BASE } = {}) {
	const nav = readNav()
	const out = ['# Parasol UI', '', '> A kit for polished desktop-style web apps on Svelte 5: a shell, lists, data views, a page editor, menus and the rules that keep them consistent.', '']
	out.push(`Every page below is Markdown. All of them in one file: ${site}${base}llms-full.txt`, '')
	for (const section of nav.sections) {
		const pages = pagesIn(section.pages).map(readPage).filter((p) => p && shown(p, dev))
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
	for (const id of ['start/build-with-an-agent', 'start/quick-start']) {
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
		.map(({ id }) => readPage(id))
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
		.map(({ id, section }) => ({ id, section, page: readPage(id) }))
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
