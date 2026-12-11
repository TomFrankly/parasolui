/**
 * A docs page's Markdown read with the editor's own reader (`@parasolui/editor/markdown`) and
 * drawn as HTML: the same document Edit opens, so what's read and what's edited can't differ. No
 * DOM, so the prerender and the browser draw a page the same way.
 *
 * `::file[path#region]` is the code it names (read by the Vite plugin), `::example[part:x]` a
 * place for the catalog's example (Example.svelte mounts it) with its code under it.
 */
import { fromMarkdown, toMarkdown } from '@parasolui/editor/markdown'
import { pageSchemaWith } from '@parasolui/editor/schema'
import { labelText } from '@parasolui/editor/markdown'
import type { DocsPage } from 'virtual:docs'

/** The schema docs pages are read and written with: the page preset with directives, HTML comments and footnotes. */
export const docsSchema = pageSchemaWith({ directives: true, htmlComments: true, footnotes: true })

export type PMNode = ReturnType<typeof fromMarkdown>
type PMMark = PMNode['marks'][number]

export type Heading = { level: number; text: string; id: string }

export type RenderContext = {
	page: DocsPage
	/** Where a link written in the page goes (the Vite plugin resolved them all). */
	link: (href: string) => string
	/** A picture's stored address as the served one. */
	image: (src: string) => string
	/** Tag each block with its Markdown line (`data-parasol-src`), for markup mode on the dev server. */
	sourceLines?: boolean
}

const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escapeAttr = (s: string) => escapeText(s).replace(/"/g, '&quot;')

/** A heading's anchor, GitHub's way (the same as docs-source.mjs's `slug`). */
export const slug = (text: string) =>
	text
		.toLowerCase()
		.replace(/[`*_~]/g, '')
		.replace(/[^\p{L}\p{N}\s-]/gu, '')
		.trim()
		.replace(/\s/g, '-')

type Spec = string | readonly unknown[]
/** A node's or a mark's own `toDOM` spec as HTML, `hole` where its content goes: for what the docs don't draw their own way. */
function specHtml(spec: Spec, hole: string): string {
	if (typeof spec === 'string') return escapeText(spec)
	if (!Array.isArray(spec)) return ''
	const [tag, ...rest] = spec as readonly unknown[]
	let attrs = ''
	let start = 0
	const first = rest[0]
	if (first && typeof first === 'object' && !Array.isArray(first)) {
		for (const [k, v] of Object.entries(first as Record<string, unknown>)) if (v != null && v !== false) attrs += ` ${k}="${escapeAttr(String(v))}"`
		start = 1
	}
	const name = String(tag).replace(/^\S+ /, '')
	if (name === 'br' || name === 'hr' || name === 'img') return `<${name}${attrs}>`
	return `<${name}${attrs}>${rest
		.slice(start)
		.map((c) => (c === 0 ? hole : specHtml(c as Spec, hole)))
		.join('')}</${name}>`
}

function markHtml(mark: PMMark, inner: string, ctx: RenderContext): string {
	switch (mark.type.name) {
		case 'strong':
			return `<strong>${inner}</strong>`
		case 'em':
			return `<em>${inner}</em>`
		case 'code':
			return `<code>${inner}</code>`
		case 'strikethrough':
			return `<s>${inner}</s>`
		case 'link': {
			const href = ctx.link(String(mark.attrs.href ?? ''))
			const outside = /^https?:/.test(href)
			return `<a href="${escapeAttr(href)}"${outside ? ' rel="noopener noreferrer"' : ''}>${inner}</a>`
		}
	}
	const spec = mark.type.spec.toDOM?.(mark, true) as Spec | undefined
	return spec ? specHtml(spec, inner) : inner
}

function inlineHtml(node: PMNode, ctx: RenderContext): string {
	let out = ''
	node.forEach((child) => {
		let html: string
		if (child.isText) html = escapeText(child.text ?? '')
		else if (child.type.name === 'hard_break') html = '<br>'
		else if (child.type.name === 'image') html = `<img src="${escapeAttr(ctx.image(String(child.attrs.src)))}" alt="${escapeAttr(String(child.attrs.alt ?? ''))}">`
		else {
			const spec = child.type.spec.toDOM?.(child) as Spec | undefined
			html = spec ? specHtml(spec, '') : escapeText(child.textContent)
		}
		for (let i = child.marks.length - 1; i >= 0; i--) html = markHtml(child.marks[i], html, ctx)
		out += html
	})
	return out
}

const childrenOf = (node: PMNode) => {
	const out: PMNode[] = []
	node.forEach((c) => out.push(c))
	return out
}

/** A run of the editor's flat list rows as real nested lists. */
function listHtml(rows: PMNode[], ctx: RenderContext): string {
	type Level = { tag: 'ul' | 'ol'; kind: string; items: { html: string; sub: Level[] }[] }
	const top: Level[] = []
	const open: Level[] = []
	const min = Math.min(...rows.map((r) => Number(r.attrs.depth ?? 0)))
	const holder = (depth: number): Level[] => {
		if (depth === 0) return top
		const parent = open[depth - 1] ?? listAt(depth - 1, 'bullet')
		if (!parent.items.length) parent.items.push({ html: '', sub: [] })
		return parent.items[parent.items.length - 1].sub
	}
	const listAt = (depth: number, kind: string): Level => {
		const have = open[depth]
		if (have && have.kind === kind) return have
		const level: Level = { tag: kind === 'ordered' ? 'ol' : 'ul', kind, items: [] }
		holder(depth).push(level)
		open[depth] = level
		open.length = depth + 1
		return level
	}
	for (const row of rows) {
		const depth = Number(row.attrs.depth ?? 0) - min
		open.length = Math.min(open.length, depth + 1)
		const kind = String(row.attrs.kind ?? 'bullet')
		const box = kind === 'todo' ? `<input type="checkbox" disabled${row.attrs.checked ? ' checked' : ''}> ` : ''
		listAt(depth, kind).items.push({ html: box + inlineHtml(row, ctx), sub: [] })
	}
	const write = (levels: Level[]): string => levels.map((l) => `<${l.tag}${l.kind === 'todo' ? ' class="docs-todo"' : ''}>${l.items.map((it) => `<li>${it.html}${write(it.sub)}</li>`).join('')}</${l.tag}>`).join('')
	return write(top)
}

function tableHtml(node: PMNode, ctx: RenderContext): string {
	const rows = childrenOf(node)
	const cell = (c: PMNode) => {
		const tag = c.type.name === 'table_header' ? 'th' : 'td'
		return `<${tag}>${childrenOf(c)
			.map((p) => inlineHtml(p, ctx))
			.join('<br>')}</${tag}>`
	}
	const isHead = (r: PMNode) => !!r.firstChild && childrenOf(r).every((c) => c.type.name === 'table_header')
	const head = rows[0] && isHead(rows[0]) ? `<thead><tr>${childrenOf(rows[0]).map(cell).join('')}</tr></thead>` : ''
	const body = (head ? rows.slice(1) : rows).map((r) => `<tr>${childrenOf(r).map(cell).join('')}</tr>`).join('')
	return `<div class="docs-table"><table>${head}<tbody>${body}</tbody></table></div>`
}

function directiveHtml(node: PMNode, ctx: RenderContext): string {
	const name = String(node.attrs.name)
	const label = labelText(node.attrs.label as string | null)
	if (name === 'file') {
		const file = ctx.page.files[label]
		if (!file) return `<p class="docs-missing">No file ${escapeText(label)}</p>`
		return `<figure class="docs-file"><figcaption><code>${escapeText(file.path)}</code></figcaption><pre data-language="${escapeAttr(file.lang)}"><code>${escapeText(file.code)}</code></pre></figure>`
	}
	if (name === 'example') {
		const ex = ctx.page.examples[label]
		if (!ex) return `<p class="docs-missing">No example ${escapeText(label)}</p>`
		return `<figure class="docs-example" data-example="${escapeAttr(label)}"><div class="docs-example-live" data-example-live></div><details class="docs-example-code"><summary>Code</summary><pre data-language="svelte"><code>${escapeText(ex.code)}</code></pre><p class="docs-example-file"><code>${escapeText(ex.file)}</code></p></details></figure>`
	}
	return ''
}

function blockHtml(node: PMNode, ctx: RenderContext, headings: Heading[]): string {
	const inner = () => blocksHtml(childrenOf(node), ctx, headings)
	switch (node.type.name) {
		case 'paragraph':
			return `<p>${inlineHtml(node, ctx)}</p>`
		case 'heading': {
			const level = Number(node.attrs.level)
			const text = node.textContent
			const id = slug(text)
			headings.push({ level, text, id })
			return `<h${level} id="${escapeAttr(id)}">${inlineHtml(node, ctx)}<a class="docs-anchor" href="#${escapeAttr(id)}" aria-label="Link to this section">#</a></h${level}>`
		}
		case 'blockquote':
			return `<blockquote>${inner()}</blockquote>`
		case 'callout':
			return `<div class="docs-callout" data-kind="${escapeAttr(String(node.attrs.kind ?? 'note').toLowerCase())}">${inner()}</div>`
		case 'code_block':
			return `<pre data-language="${escapeAttr(String(node.attrs.language ?? ''))}"><code>${escapeText(node.textContent)}</code></pre>`
		case 'horizontal_rule':
			return '<hr>'
		case 'image': {
			const caption = node.attrs.caption ? `<figcaption>${escapeText(String(node.attrs.caption))}</figcaption>` : ''
			return `<figure class="docs-picture"><img src="${escapeAttr(ctx.image(String(node.attrs.src)))}" alt="${escapeAttr(String(node.attrs.alt ?? ''))}" loading="lazy">${caption}</figure>`
		}
		case 'table':
			return tableHtml(node, ctx)
		case 'toggle': {
			const [summary, ...rest] = childrenOf(node)
			return `<details class="docs-toggle"><summary>${summary ? inlineHtml(summary, ctx) : ''}</summary>${blocksHtml(rest, ctx, headings)}</details>`
		}
		case 'directive':
			return directiveHtml(node, ctx)
		case 'html_comment':
			return ''
	}
	const spec = node.type.spec.toDOM?.(node) as Spec | undefined
	if (!spec) return ''
	return specHtml(spec, node.isTextblock ? inlineHtml(node, ctx) : node.isLeaf ? '' : inner())
}

function blocksHtml(nodes: PMNode[], ctx: RenderContext, headings: Heading[], lines?: (number | null)[]): string {
	let html = ''
	const tag = (i: number, out: string) => {
		const line = lines?.[i]
		return line && ctx.page.file ? out.replace(/^<([a-z0-9]+)/, `<$1 data-parasol-src="${ctx.page.file}:${line + ctx.page.bodyLine - 1}"`) : out
	}
	for (let i = 0; i < nodes.length; ) {
		if (nodes[i].type.name === 'flat_list_item') {
			const start = i
			const run: PMNode[] = []
			while (i < nodes.length && nodes[i].type.name === 'flat_list_item') run.push(nodes[i++])
			html += tag(start, listHtml(run, ctx))
		} else {
			html += tag(i, blockHtml(nodes[i], ctx, headings))
			i++
		}
	}
	return html
}

/** Each top-level block's first line in the body (1-based), found by writing the block back: the round-trip test keeps that exact. */
function blockLines(doc: PMNode, body: string): (number | null)[] {
	const lines = body.split('\n')
	let at = 0
	return childrenOf(doc).map((block) => {
		const first = toMarkdown(docsSchema.node('doc', null, [block])).split('\n')[0]
		for (let i = at; i < lines.length; i++) {
			if (lines[i] === first) {
				at = i + 1
				return i + 1
			}
		}
		return null
	})
}

/** A page's body as a document of the docs schema. */
export const readBody = (body: string): PMNode => fromMarkdown(body, docsSchema)

/** A page's body as HTML, with its headings for the "On this page" list. */
export function renderPage(ctx: RenderContext): { html: string; headings: Heading[] } {
	const doc = readBody(ctx.page.body)
	const headings: Heading[] = []
	const html = blocksHtml(childrenOf(doc), ctx, headings, ctx.sourceLines ? blockLines(doc, ctx.page.body) : undefined)
	return { html, headings }
}
