/**
 * The docs' Vite plugin.
 *
 * - `virtual:docs`: the nav, a loader per page and the site's addresses. A build has only the
 *   pages marked `status: ready`; the dev server has every page.
 * - `virtual:docs-page/<id>`: one page, with the code its `::file`s show, its examples' code and
 *   where each of its links goes (src/env.d.ts has the shape).
 * - A build also writes `llms.txt`, `index.md` (the agents' index), `llms-full.txt`, each page's Markdown at `<id>.md`, and the
 *   pictures in docs/images.
 * - The dev server only (a build carries none of it): `__docs/page` reads a page, `__docs/save`
 *   writes a page's body back to its file (and its title, summary and status, `withMeta`), `__docs/upload` saves a pasted picture in
 *   docs/images/<page id>/, `images/` serves them, and a change to a docs file (an agent's edit,
 *   another tab's save) is sent to the open pages as `docs:changed`. Requests from another site
 *   are refused. Nothing here runs git: committing stays in the PR loop.
 */
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join, relative, sep } from 'node:path'
import { BASE, CATALOG_URL, COMPONENTS_FILE, DEMO_URL, PROPS_DIR, pagesIn, HOME_URL, DOCS, GENERATED, generatedOf, directivesOf, exampleFile, REPO, REPO_URL, imageDir, imageSrc, llmsFull, llmsTxt, agentsIndex, searchIndex, linksOf, navIds, pageHref, readNav, readPage, resolveDirectives, resolveLink, shown, standalone, withMeta } from './docs-source.mjs'

const NAV = 'virtual:docs'
const PAGE = 'virtual:docs-page/'
/** The largest picture a paste may save. */
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024
const PICTURES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.mp4': 'video/mp4', '.webm': 'video/webm' }
const EXTENSION_OF = Object.fromEntries(Object.entries(PICTURES).map(([ext, type]) => [type, ext]))

export const hashOf = (text) => createHash('sha1').update(text).digest('hex').slice(0, 12)

/** A page as `virtual:docs-page/<id>` gives it. */
export function pageData(id, nav = readNav(), base = BASE, dev = false) {
	const page = readPage(id, { dev })
	if (!page) return null
	const fromFile = page.file ?? `docs/${id}.md`
	const { files, examples, props, errors } = resolveDirectives(page.body)
	const links = {}
	for (const { href } of linksOf(page.body)) links[href] = resolveLink(href, fromFile, nav, base).href
	return {
		id,
		file: page.file,
		generated: page.generated ?? null,
		meta: { status: 'draft', ...page.meta, title: page.meta.title ?? id },
		body: page.body,
		bodyLine: page.head.split('\n').length,
		hash: hashOf(page.body),
		files,
		examples,
		props,
		links,
		markdown: standalone(page),
		errors,
	}
}

/** Request from this site only: a page on another site can't write files through the dev server. */
function sameSite(req) {
	const site = req.headers['sec-fetch-site']
	if (site) return site === 'same-origin'
	const origin = req.headers.origin
	if (!origin) return true
	try {
		return new URL(origin).host === req.headers.host
	} catch {
		return false
	}
}

const send = (res, status, body) => {
	res.statusCode = status
	res.setHeader('content-type', 'application/json')
	res.end(JSON.stringify(body))
}

const sendText = (res, text, type = 'text/plain') => {
	res.setHeader('content-type', `${type}; charset=utf-8`)
	res.end(text)
}

const readBody = (req, limit) =>
	new Promise((resolve, reject) => {
		const chunks = []
		let size = 0
		req.on('data', (c) => {
			size += c.length
			if (size > limit) {
				reject(new Error('too large'))
				req.destroy()
			} else chunks.push(c)
		})
		req.on('end', () => resolve(Buffer.concat(chunks)))
		req.on('error', reject)
	})

/** A pasted file's name as a safe one in its page's folder, numbered when the name is taken. */
function freeName(dir, name, type) {
	const ext = EXTENSION_OF[type] ?? ''
	const stem =
		basename(name, extname(name))
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'picture'
	let candidate = `${stem}${ext}`
	for (let n = 2; existsSync(join(dir, candidate)); n++) candidate = `${stem}-${n}${ext}`
	return candidate
}

export function docsPlugin() {
	let dev = false
	let base = BASE
	/** Files a page reads besides its own (its `::file`s and examples), repo path → page ids. */
	const reads = new Map()

	const navModule = () => {
		const nav = readNav()
		const pageOf = (id) => {
			const page = readPage(id, { dev })
			return page && shown(page, dev) ? { id, title: page.meta.title ?? id, summary: page.meta.summary ?? '', status: page.meta.status ?? 'draft', href: pageHref(id, nav, base) } : null
		}
		// A section's entries as the nav draws them: pages, and groups of them (empty ones left out).
		const tree = (entries) =>
			entries
				.map((e) => {
					if (typeof e === 'string') return pageOf(e)
					const items = tree(e.pages ?? [])
					return items.length ? { group: e.group, items } : null
				})
				.filter(Boolean)
		const sections = nav.sections
			.map((s) => ({ title: s.title, items: tree(s.pages), pages: pagesIn(s.pages).map(pageOf).filter(Boolean) }))
			.filter((s) => s.pages.length)
		const ids = sections.flatMap((s) => s.pages.map((p) => p.id))
		const loaders = ids.map((id) => `${JSON.stringify(id)}: () => import(${JSON.stringify(PAGE + id)})`).join(',\n')
		// Only the examples a page embeds, so a build compiles those and not the catalog's every one.
		const used = new Set(ids.flatMap((id) => directivesOf(readPage(id, { dev }).body).filter((d) => d.name === 'example').map((d) => exampleFile(d.label))).filter(Boolean))
		const examples = [...used].map((file) => `${JSON.stringify(file)}: () => import(${JSON.stringify(join(REPO, file))})`).join(',\n')
		return `export const nav = ${JSON.stringify({ sections })}\nexport const pages = {${loaders}}\nexport const examples = {${examples}}\nexport const site = ${JSON.stringify({ base, repoUrl: REPO_URL, catalogUrl: CATALOG_URL, homeUrl: HOME_URL, demoUrl: DEMO_URL })}\n`
	}

	return {
		name: 'parasol-docs',
		config: () => ({ base: BASE }),
		configResolved(config) {
			dev = config.command === 'serve'
			base = config.base
		},
		resolveId: (id) => (id === NAV || id.startsWith(PAGE) ? `\0${id}` : null),
		load(id) {
			if (id === `\0${NAV}`) return navModule()
			if (!id.startsWith(`\0${PAGE}`)) return null
			const pageId = id.slice(PAGE.length + 1)
			const data = pageData(pageId, readNav(), base, dev)
			if (!data) throw new Error(`docs/nav.json lists ${pageId}, which has no file`)
			for (const f of [...Object.values(data.files).map((f) => f.path), ...Object.values(data.examples).map((e) => e.file), ...Object.values(data.props).map((p) => p.data)]) reads.set(f, new Set([...(reads.get(f) ?? []), pageId]))
			if (!dev) for (const e of data.errors) this.error(`${data.file}:${data.bodyLine + e.line - 1}: ${e.message}`)
			return `export default ${JSON.stringify(data)}`
		},
		generateBundle(options) {
			// The prerender's server build (`vite build --ssr`) needs none of these.
			if (this.environment?.config.consumer === 'server') return
			this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llmsTxt({ base }) })
			this.emitFile({ type: 'asset', fileName: 'index.md', source: agentsIndex({ base }) })
			this.emitFile({ type: 'asset', fileName: 'llms-full.txt', source: llmsFull() })
			this.emitFile({ type: 'asset', fileName: 'search.json', source: JSON.stringify(searchIndex({ base })) })
			const nav = readNav()
			for (const { id } of navIds(nav)) {
				const page = readPage(id)
				if (page && shown(page, false)) this.emitFile({ type: 'asset', fileName: `${id}.md`, source: standalone(page) })
			}
			const images = join(DOCS, 'images')
			const walk = (dir) => {
				for (const entry of readdirSync(dir, { withFileTypes: true })) {
					const full = join(dir, entry.name)
					if (entry.isDirectory()) walk(full)
					else if (PICTURES[extname(entry.name).toLowerCase()]) this.emitFile({ type: 'asset', fileName: relative(DOCS, full).split(sep).join('/'), source: readFileSync(full) })
				}
			}
			if (existsSync(images)) walk(images)
		},
		configureServer(server) {
			const api = `${base}__docs/`
			const invalidate = (ids) => {
				for (const id of [`\0${NAV}`, ...ids.map((p) => `\0${PAGE}${p}`)]) {
					const mod = server.moduleGraph.getModuleById(id)
					if (mod) server.moduleGraph.invalidateModule(mod)
				}
			}
			const changed = (file) => {
				const path = relative(REPO, file).split(sep).join('/')
				const ids = []
				let navChanged = false
				const m = /^docs\/(.+)\.md$/.exec(path)
				if (path === 'docs/nav.json') navChanged = true
				else if (m) ids.push(m[1])
				ids.push(...(reads.get(path) ?? []))
				// COMPONENTS.md and the props index make the component pages and the nav; a page's `parts:` feed All components.
				if (path === COMPONENTS_FILE || path === `${PROPS_DIR}/index.json`) {
					ids.push(...Object.keys(GENERATED), ...readNav().sections.flatMap((s) => pagesIn(s.pages)).filter((id) => generatedOf(id)))
					navChanged = true
				} else if (m && !generatedOf(m[1])) ids.push(...Object.keys(GENERATED))
				if (!ids.length && !navChanged) return
				invalidate(ids)
				for (const id of new Set(ids)) {
					const page = existsSync(join(REPO, `docs/${id}.md`)) || generatedOf(id) ? pageData(id, readNav(), base, true) : null
					server.ws.send({ type: 'custom', event: 'docs:changed', data: { id, hash: page?.hash ?? null } })
				}
				// The nav shows titles and the examples a page embeds come with it: a change to a page's front matter or directives reloads every page.
				const shape = m && existsSync(file) ? navShape(m[1]) : null
				if (m && shape !== shapes.get(m[1])) {
					shapes.set(m[1], shape)
					navChanged = true
				}
				if (navChanged) server.ws.send({ type: 'custom', event: 'docs:nav', data: {} })
			}
			/** What of a page the nav module reads: its front matter and its examples. */
			const navShape = (id) => {
				const page = readPage(id, { dev: true })
				return page ? page.head + directivesOf(page.body).filter((d) => d.name === 'example').map((d) => d.label).join() : null
			}
			const shapes = new Map(navIds().map(({ id }) => [id, generatedOf(id) ? null : navShape(id)]))
			server.watcher.add([DOCS, join(REPO, COMPONENTS_FILE), join(REPO, PROPS_DIR)])
			server.watcher.on('change', changed)
			server.watcher.on('add', changed)
			server.watcher.on('unlink', changed)

			server.middlewares.use(async (req, res, next) => {
				const url = new URL(req.url ?? '/', 'http://docs.local')
				if (url.pathname.startsWith(`${base}images/`)) {
					const rel = decodeURIComponent(url.pathname.slice(base.length))
					const full = join(DOCS, rel)
					if (!full.startsWith(join(DOCS, 'images') + sep) || !existsSync(full) || !statSync(full).isFile()) return next()
					res.setHeader('content-type', PICTURES[extname(full).toLowerCase()] ?? 'application/octet-stream')
					return void createReadStream(full).pipe(res)
				}
				// What a build writes beside the pages: each page's Markdown, llms.txt and the search index.
				const rest = url.pathname.startsWith(base) ? decodeURIComponent(url.pathname.slice(base.length)) : null
				if (rest === 'llms.txt') return sendText(res, llmsTxt({ dev: true, base }))
				if (rest === 'index.md') return sendText(res, agentsIndex({ dev: true, base }))
				if (rest === 'llms-full.txt') return sendText(res, llmsFull({ dev: true }))
				if (rest === 'search.json') return sendText(res, JSON.stringify(searchIndex({ dev: true, base })), 'application/json')
				const md = rest && /^(.+)\.md$/.exec(rest)
				if (md && navIds().some((p) => p.id === md[1])) {
					const page = readPage(md[1], { dev: true })
					if (page) return sendText(res, standalone(page), 'text/markdown')
				}
				if (!url.pathname.startsWith(api)) return next()
				if (!sameSite(req)) return send(res, 403, { error: 'The docs API answers only its own pages.' })
				const route = url.pathname.slice(api.length)
				const id = url.searchParams.get('id') ?? ''
				const nav = readNav()
				const listed = navIds(nav).some((p) => p.id === id)
				try {
					if (route === 'page' && req.method === 'GET') {
						const data = listed ? pageData(id, nav, base, true) : null
						return data ? send(res, 200, data) : send(res, 404, { error: `No page ${id}` })
					}
					if (route === 'save' && req.method === 'POST') {
						if (req.headers['content-type'] !== 'application/json') return send(res, 415, { error: 'Send JSON.' })
						const { body, hash, meta } = JSON.parse(String(await readBody(req, MAX_UPLOAD_BYTES)))
						const page = listed && !generatedOf(id) ? readPage(id) : null
						if (!page) return send(res, 404, { error: `No page ${id} to save` })
						if (typeof body !== 'string') return send(res, 400, { error: 'No body' })
						if (hash !== hashOf(page.body)) return send(res, 409, { error: 'The file changed since this page read it.', hash: hashOf(page.body), body: page.body })
						let head = page.head
						if (meta) {
							try {
								head = withMeta(page.head, meta)
							} catch (e) {
								return send(res, 400, { error: e.message })
							}
						}
						writeFileSync(join(REPO, page.file), head + body)
						return send(res, 200, { hash: hashOf(body) })
					}
					if (route === 'upload' && req.method === 'POST') {
						const type = String(req.headers['content-type'] ?? '').split(';')[0]
						if (!listed || generatedOf(id)) return send(res, 404, { error: `No page ${id}` })
						if (!EXTENSION_OF[type]) return send(res, 415, { error: `A docs page keeps images and videos (${Object.keys(EXTENSION_OF).join(', ')}), not ${type || 'this file'}.` })
						const bytes = await readBody(req, MAX_UPLOAD_BYTES)
						const dir = join(REPO, imageDir(id))
						mkdirSync(dir, { recursive: true })
						const name = freeName(dir, url.searchParams.get('name') ?? 'picture', type)
						writeFileSync(join(dir, name), bytes)
						return send(res, 200, { src: imageSrc(id, name) })
					}
				} catch (e) {
					return send(res, e.message === 'too large' ? 413 : 500, { error: e.message })
				}
				return send(res, 404, { error: `No ${route}` })
			})
		},
	}
}
