/**
 * Tiny builders for the page editor's saved JSON (@parasolui/editor's schema), so the sample pages read
 * like the page they make: `doc(h(1, 'Title page'), p(b('Art'), ' is a…'))`.
 * Plain data in, plain data out: no ProseMirror here, so the generator stays pure and fast.
 */
export type Mark = { type: 'strong' | 'em' | 'underline' | 'strikethrough' | 'code' | 'link' | 'textColor' | 'highlight'; attrs?: { href: string } | { color: string } }
export type Json = { type: string; attrs?: Record<string, unknown>; content?: Json[]; text?: string; marks?: Mark[] }
/** Inline content: a string is plain text. */
export type Inline = string | Json

const inline = (parts: Inline[]): Json[] => parts.filter((x) => x !== '').map((x) => (typeof x === 'string' ? { type: 'text', text: x } : x))
const marked = (mark: Mark) => (text: string): Json => ({ type: 'text', text, marks: [mark] })

export const b = marked({ type: 'strong' })
export const i = marked({ type: 'em' })
export const u = marked({ type: 'underline' })
export const s = marked({ type: 'strikethrough' })
export const c = marked({ type: 'code' })
export const a = (text: string, href: string): Json => ({ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] })
/** Text in a colour, or highlighted (Notion's colour names: red, yellow, …). */
export const tc = (text: string, color: string): Json => ({ type: 'text', text, marks: [{ type: 'textColor', attrs: { color } }] })
export const hl = (text: string, color: string): Json => ({ type: 'text', text, marks: [{ type: 'highlight', attrs: { color } }] })
/** A chip for another page (`page:<id>`) or a date (`date:today`). */
export const at = (id: string, label: string): Json => ({ type: 'mention', attrs: { id, label } })
export const br = (): Json => ({ type: 'hard_break' })

export const p = (...parts: Inline[]): Json => ({ type: 'paragraph', ...(parts.length ? { content: inline(parts) } : {}) })
export const h = (level: 1 | 2 | 3, ...parts: Inline[]): Json => ({ type: 'heading', attrs: { level }, content: inline(parts) })
export type ListKind = 'bullet' | 'ordered' | 'todo'
export const li = (kind: ListKind, depth: number, parts: Inline | Inline[], checked = false): Json => ({
	type: 'flat_list_item',
	attrs: { kind, depth, checked },
	content: inline(Array.isArray(parts) ? parts : [parts]),
})
export const bullet = (parts: Inline | Inline[], depth = 0) => li('bullet', depth, parts)
export const num = (parts: Inline | Inline[], depth = 0) => li('ordered', depth, parts)
export const todo = (parts: Inline | Inline[], checked = false, depth = 0) => li('todo', depth, parts, checked)
export const quote = (...blocks: Json[]): Json => ({ type: 'blockquote', content: blocks })
/** A toggle: its summary line, then the blocks it opens to. */
export const toggle = (summary: Inline, ...blocks: Json[]): Json => ({ type: 'toggle', content: [{ type: 'toggle_summary', content: inline([summary]) }, ...blocks] })
/** A callout: its kind (note, tip, important, warning or caution, shown with its icon as GitHub's alerts; null for the plain box), then its blocks. */
type Kind = 'note' | 'tip' | 'important' | 'warning' | 'caution'
const KIND_ICON: Record<Kind, string> = { note: 'lucide:info', tip: 'lucide:lightbulb', important: 'lucide:message-square-warning', warning: 'lucide:triangle-alert', caution: 'lucide:octagon-alert' }
export const callout = (kind: Kind | null, ...blocks: Json[]): Json => ({ type: 'callout', attrs: { kind, icon: kind ? { type: 'icon', name: KIND_ICON[kind] } : null }, content: blocks })
/** A callout with no kind and this icon (an emoji, or an icon name such as 'lucide:info'), then its blocks. */
export const iconCallout = (icon: string, ...blocks: Json[]): Json => ({ type: 'callout', attrs: { kind: null, icon: icon.includes(':') ? { type: 'icon', name: icon } : { type: 'emoji', emoji: icon } }, content: blocks })
export const code = (text: string): Json => ({ type: 'code_block', ...(text ? { content: [{ type: 'text', text }] } : {}) })
export const hr = (): Json => ({ type: 'horizontal_rule' })
/** A column list: each column a list of blocks, with its share of the row when it isn't an even one. */
export const columns = (...cols: (Json[] | { width: number; blocks: Json[] })[]): Json => ({
	type: 'column_list',
	content: cols.map((col) => (Array.isArray(col) ? { type: 'column', content: col } : { type: 'column', attrs: { width: col.width }, content: col.blocks })),
})
export const img = (src: string, alt = ''): Json => ({ type: 'image', attrs: { src, alt } })
/** A picture inside a line of text, or inside a link with `href` (`[![alt](src)](href)` in Markdown). */
export const inlineImg = (src: string, alt = '', href?: string): Json => ({ type: 'inline_image', attrs: { src, alt }, ...(href && { marks: [{ type: 'link', attrs: { href } }] }) })
export const embed = (href: string): Json => ({ type: 'embed', attrs: { href } })
/** A page inside this one, placed in its text (a page block; the tree says which pages are inside). */
export const sub = (page: string, title: string): Json => ({ type: 'page', attrs: { page, title } })
/** A page: blocks, with arrays flattened and nothing (false, null) dropped, so builders can use `cond && block`. */
export const doc = (...blocks: (Json | Json[] | false | null | undefined)[]): Json => ({ type: 'doc', content: blocks.flat().filter((x): x is Json => !!x) })
