/**
 * `npm run check:docs`: the docs site's pages hold together.
 *
 * - Every page nav.json lists has its file in docs/, and every page file in docs/ is in nav.json.
 *   A generated page (All components and each component's page, from COMPONENTS.md) has no file;
 *   a file in docs/components/ named for a component page extends it, and any other is a mistake.
 * - Each component page has its own slug, and each `::props[Name]` names one component in the
 *   generated props data (apps/docs/src/props).
 * - Front matter has only known fields, a title, and a status of ready, draft or stub.
 * - Every `parts:` name is a part packages/ui/COMPONENTS.md lists.
 * - Every `::example[part:x]` is a catalog example, and every `::file[path#region]` is a file
 *   with that region.
 * - Every link to a repo file goes to one that exists, a link to a page's heading goes to a
 *   heading it has, and every picture is a file.
 *
 * Prints each problem as `file:line: message` and exits 1 when there is one.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { COMPONENTS_FILE, DOCS, FIELDS, GENERATED, REPO, STATUSES, anchorsOf, componentPages, generatedOf, splitPage, linksOf, navIds, pageFile, readComponents, readNav, readPage, resolveDirectives, resolveLink } from './docs-source.mjs'

/** Folders of docs/ that are pages for the site (the rest, like design-rules.md, are the repo's own docs). */
export const PAGE_FOLDERS = ['start', 'guides', 'components', 'design-system']

const walk = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? walk(join(dir, name)) : [join(dir, name)]))

export function checkDocs() {
	const problems = []
	const at = (file, line, message) => problems.push({ file, line, message })
	let nav
	try {
		nav = readNav()
	} catch (e) {
		at('docs/nav.json', 1, `nav.json doesn't read: ${e.message}`)
		return problems
	}
	const listed = navIds(nav)
	const ids = new Set()
	for (const { id } of listed) {
		if (ids.has(id)) at('docs/nav.json', 1, `${id} is listed twice`)
		ids.add(id)
		if (!generatedOf(id) && !existsSync(join(REPO, pageFile(id)))) at('docs/nav.json', 1, `${id} is listed, but ${pageFile(id)} doesn't exist`)
	}
	for (const error of componentPages().errors) at(COMPONENTS_FILE, 1, error)
	for (const folder of PAGE_FOLDERS) {
		const dir = join(DOCS, folder)
		if (!existsSync(dir)) continue
		for (const full of walk(dir)) {
			if (!full.endsWith('.md')) continue
			const id = relative(DOCS, full).replace(/\\/g, '/').replace(/\.md$/, '')
			if (GENERATED[id]) at(`docs/${id}.md`, 1, `${id} is generated from ${GENERATED[id].from}: change that, and remove this file`)
			else if (!ids.has(id) && folder === 'components') at(`docs/${id}.md`, 1, `no component page is ${id}: a file here extends the page of the component its name is (Button → button.md)`)
			else if (!ids.has(id)) at(`docs/${id}.md`, 1, `this page isn't in docs/nav.json`)
		}
	}

	const parts = new Set(readComponents().flatMap((g) => g.rows.flatMap((r) => r.names)))
	const anchors = new Map()
	const pages = []
	for (const { id } of listed) {
		if (!generatedOf(id) && !existsSync(join(REPO, pageFile(id)))) continue
		const page = readPage(id, { dev: true })
		pages.push(page)
		anchors.set(id, new Set(anchorsOf(page.body)))
	}

	for (const page of pages) {
		const file = page.file ?? pageFile(page.id)
		const line = (n) => (page.head ? page.head.split('\n').length - 1 : 0) + n
		if (page.extension) {
			const own = splitPage(readFileSync(join(REPO, page.extension), 'utf8')).meta
			for (const key of Object.keys(own)) if (!FIELDS.includes(key)) at(page.extension, 1, `front matter has ${key}, which isn't one of ${FIELDS.join(', ')}`)
			if (own.status && !STATUSES.includes(own.status)) at(page.extension, 1, `status is ${own.status}; use one of ${STATUSES.join(', ')}`)
		}
		if (!page.generated) {
			for (const key of Object.keys(page.meta)) if (!FIELDS.includes(key)) at(file, 1, `front matter has ${key}, which isn't one of ${FIELDS.join(', ')}`)
			if (!page.meta.title) at(file, 1, 'front matter has no title')
			if (!STATUSES.includes(page.meta.status)) at(file, 1, `status is ${page.meta.status ?? 'missing'}; use one of ${STATUSES.join(', ')}`)
			for (const name of [page.meta.parts ?? []].flat()) if (!parts.has(name)) at(file, 1, `parts: names ${name}, which packages/ui/COMPONENTS.md doesn't list`)
		}
		for (const error of resolveDirectives(page.body).errors) at(file, line(error.line), error.message)
		for (const link of linksOf(page.body)) {
			const where = resolveLink(link.href, file, nav)
			if (!where.target) {
				if (link.href.startsWith('#') && !anchors.get(page.id)?.has(link.href.slice(1))) at(file, line(link.line), `${link.href} isn't a heading on this page`)
				continue
			}
			if (!where.page && !existsSync(join(REPO, where.target))) {
				at(file, line(link.line), `${link.image ? 'picture' : 'link'} ${link.href} goes to ${where.target}, which doesn't exist`)
				continue
			}
			if (where.page && where.anchor && !anchors.get(where.page)?.has(where.anchor)) at(file, line(link.line), `${link.href}: ${where.page} has no heading #${where.anchor}`)
		}
	}
	return problems
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const problems = checkDocs()
	for (const p of problems) console.log(`${p.file}:${p.line}: ${p.message}`)
	if (problems.length) {
		console.log(`\ncheck:docs: ${problems.length} problem${problems.length === 1 ? '' : 's'}`)
		process.exit(1)
	}
	console.log(`check:docs: ${navIds().length} pages hold together`)
}
