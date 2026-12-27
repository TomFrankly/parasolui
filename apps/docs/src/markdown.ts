/**
 * A docs page's Markdown read with the editor's own reader (`@parasolui/editor/markdown`) and
 * drawn as blocks (Blocks.svelte): the same document Edit opens, so what's read and what's edited can't differ. No
 * DOM, so the prerender and the browser draw a page the same way.
 *
 * `::file[path#region]` is the code it names (read by the Vite plugin), `::example[part:x]` a
 * place for the catalog's example (examples.ts mounts it) with its code under it, and
 * `::props[Name]` a component's props tables (the generated data in src/props, read by the plugin).
 */
import { fromMarkdown, toMarkdown } from '@parasolui/editor/markdown'
import { pageSchemaWith } from '@parasolui/editor/schema'
import { labelText } from '@parasolui/editor/markdown'
import type { DocsPage, DocsProps } from 'virtual:docs'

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
	return `<table>${head}<tbody>${body}</tbody></table>`
}

/**
 * A page's body as blocks: runs of plain HTML, and the blocks the kit draws (Blocks.svelte): code in
 * a CodeBlock, a table in a ContentTable, callouts and toggles in the page editor's look, pictures
 * with their action bar, and the catalog's examples.
 */
export type Block = { src?: string } & (
	| { type: 'html'; html: string }
	| { type: 'code'; code: string; language: string; path?: string }
	| { type: 'table'; html: string }
	| { type: 'callout'; kind: string; blocks: Block[] }
	| { type: 'toggle'; summary: string; blocks: Block[] }
	| { type: 'image'; url: string; alt: string; caption: string }
	| { type: 'example'; label: string; code: string; file: string }
)

const HEADING_LINK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>'

const PROPS_COLUMN = { prop: 'Prop', event: 'Event', snippet: 'Snippet' } as const

/**
 * A `::props` as tables (ContentTable, as the page's own tables), each prop's name with its marks
 * (Required, Bindable, and Event or Snippet when those are rows), its type, default and
 * description, then the types it also takes the props of. docs-source.mjs `propsOf` decides the
 * tables (SPLIT_KINDS).
 */
/**
 * Code with a line-break chance after each dot between names, opening bracket and comma, so a long
 * expression wraps at its joints and a name (FIND_LIMIT, PAPER_DESK_DEFAULT_COLOR) never splits.
 */
export const softBreaks = (code: string) =>
	escapeText(code)
		.replace(/([\w$)\]])\.(?=[A-Za-z_$])/g, '$1.<wbr>')
		.replace(/([(\[{,])(?=[^\s)\]}])/g, '$1<wbr>')

function propsBlocks(props: DocsProps, ctx: RenderContext): Block[] {
	const out: Block[] = []
	const text = (md: string) =>
		childrenOf(readBody(md))
			.map((p) => inlineHtml(p, ctx))
			.join('<br>')
	for (const t of props.tables) {
		if (t.title) out.push({ type: 'html', html: `<p class="docs-props-kind">${escapeText(t.title)}</p>` })
		const withDefault = t.kind === null || t.kind === 'prop'
		if (!t.rows.length) {
			out.push({ type: 'html', html: '<p class="docs-props-none">No props of its own.</p>' })
			continue
		}
		const head = `<thead><tr><th>${PROPS_COLUMN[t.kind ?? 'prop']}</th><th>Type</th>${withDefault ? '<th>Default</th>' : ''}<th>Description</th></tr></thead>`
		const rows = t.rows
			.map((p) => {
				const marks = [p.required && 'Required', p.bindable && 'Bindable', p.deprecated && 'Deprecated', t.kind === null && p.kind !== 'prop' && PROPS_COLUMN[p.kind]].filter(Boolean)
				const name = `<code>${escapeText(p.name)}</code>${marks.map((m) => ` <span class="docs-prop-mark">${m}</span>`).join('')}`
				const def = withDefault ? `<td class="docs-prop-default">${p.default ? `<code>${softBreaks(p.default)}</code>` : ''}</td>` : ''
				return `<tr><td class="docs-prop-name">${name}</td><td class="docs-prop-type"><code>${escapeText(p.type)}</code></td>${def}<td>${text(p.description)}</td></tr>`
			})
			.join('')
		out.push({ type: 'table', html: `<table class="docs-props">${head}<tbody>${rows}</tbody></table>` })
	}
	if (props.extends.length) out.push({ type: 'html', html: `<p class="docs-props-also">Also takes the props of ${props.extends.map((e) => `<code>${escapeText(e)}</code>`).join(', ')}.</p>` })
	return out
}

function directiveBlock(node: PMNode, ctx: RenderContext): Block | Block[] | null {
	const name = String(node.attrs.name)
	const label = labelText(node.attrs.label as string | null)
	if (name === 'file') {
		const file = ctx.page.files[label]
		if (!file) return { type: 'html', html: `<p class="docs-missing">No file ${escapeText(label)}</p>` }
		return { type: 'code', code: file.code, language: file.lang, path: file.path }
	}
	if (name === 'example') {
		const ex = ctx.page.examples[label]
		if (!ex) return { type: 'html', html: `<p class="docs-missing">No example ${escapeText(label)}</p>` }
		return { type: 'example', label, code: ex.code, file: ex.file }
	}
	if (name === 'props') {
		const props = ctx.page.props[label]
		if (!props) return { type: 'html', html: `<p class="docs-missing">No props for ${escapeText(label)}</p>` }
		return propsBlocks(props, ctx)
	}
	return null
}

function block(node: PMNode, ctx: RenderContext, headings: Heading[]): Block | Block[] | null {
	const inner = () => blocksOf(childrenOf(node), ctx, headings)
	const html = (h: string): Block => ({ type: 'html', html: h })
	switch (node.type.name) {
		case 'paragraph':
			return html(`<p>${inlineHtml(node, ctx)}</p>`)
		case 'heading': {
			const level = Number(node.attrs.level)
			const text = node.textContent
			const id = slug(text)
			headings.push({ level, text, id })
			return html(`<h${level} id="${escapeAttr(id)}">${inlineHtml(node, ctx)}<a class="docs-anchor" href="#${escapeAttr(id)}" aria-label="Copy link to this section">${HEADING_LINK}</a></h${level}>`)
		}
		case 'blockquote':
			return html(`<blockquote>${htmlOf(inner())}</blockquote>`)
		case 'callout':
			return { type: 'callout', kind: String(node.attrs.kind ?? '').toLowerCase(), blocks: inner() }
		case 'code_block':
			return { type: 'code', code: node.textContent, language: String(node.attrs.language ?? '') }
		case 'horizontal_rule':
			return html('<hr>')
		case 'image':
			return { type: 'image', url: ctx.image(String(node.attrs.src)), alt: String(node.attrs.alt ?? ''), caption: String(node.attrs.caption ?? '') }
		case 'table':
			return { type: 'table', html: tableHtml(node, ctx) }
		case 'toggle': {
			const [summary, ...rest] = childrenOf(node)
			return { type: 'toggle', summary: summary ? inlineHtml(summary, ctx) : '', blocks: blocksOf(rest, ctx, headings) }
		}
		case 'directive':
			return directiveBlock(node, ctx)
		case 'html_comment':
			return null
	}
	const spec = node.type.spec.toDOM?.(node) as Spec | undefined
	if (!spec) return null
	return html(specHtml(spec, node.isTextblock ? inlineHtml(node, ctx) : node.isLeaf ? '' : htmlOf(inner())))
}

/** Blocks as plain HTML, where only HTML fits (inside a quote). */
function htmlOf(blocks: Block[]): string {
	return blocks
		.map((b) => {
			if (b.type === 'html' || b.type === 'table') return b.html
			if (b.type === 'code') return `<pre><code>${escapeText(b.code)}</code></pre>`
			if (b.type === 'callout' || b.type === 'toggle') return htmlOf(b.blocks)
			if (b.type === 'image') return `<img src="${escapeAttr(b.url)}" alt="${escapeAttr(b.alt)}">`
			return ''
		})
		.join('')
}

function blocksOf(nodes: PMNode[], ctx: RenderContext, headings: Heading[], lines?: (number | null)[]): Block[] {
	const out: Block[] = []
	const push = (b: Block | Block[] | null, i: number) => {
		if (Array.isArray(b)) return b.forEach((one, n) => push(one, n ? -1 : i))
		if (!b) return
		const line = lines?.[i]
		const src = line && ctx.page.file ? `${ctx.page.file}:${line + ctx.page.bodyLine - 1}` : undefined
		if (b.type === 'html') {
			const html = src ? b.html.replace(/^<([a-z0-9]+)/, `<$1 data-parasol-src="${src}"`) : b.html
			const last = out[out.length - 1]
			if (last?.type === 'html') last.html += html
			else out.push({ type: 'html', html })
		} else out.push(src ? { ...b, src } : b)
	}
	for (let i = 0; i < nodes.length; ) {
		if (nodes[i].type.name === 'flat_list_item') {
			const start = i
			const run: PMNode[] = []
			while (i < nodes.length && nodes[i].type.name === 'flat_list_item') run.push(nodes[i++])
			push({ type: 'html', html: listHtml(run, ctx) }, start)
		} else {
			push(block(nodes[i], ctx, headings), i)
			i++
		}
	}
	return out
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

/** A page's body as blocks, with its headings for the "On this page" list. */
export function renderPage(ctx: RenderContext): { blocks: Block[]; headings: Heading[] } {
	const doc = readBody(ctx.page.body)
	const headings: Heading[] = []
	const blocks = blocksOf(childrenOf(doc), ctx, headings, ctx.sourceLines ? blockLines(doc, ctx.page.body) : undefined)
	return { blocks, headings }
}
