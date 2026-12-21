/** A page with a block of every kind, as saved JSON: what the block selection's boxes are measured over (editor-selection.spec.ts). */
type Json = { type: string; attrs?: Record<string, unknown>; content?: Json[]; text?: string }

const text = (t: string): Json => ({ type: 'text', text: t })
export const p = (t: string, depth = 0): Json => ({ type: 'paragraph', attrs: { depth }, content: [text(t)] })
export const h = (level: number, t: string): Json => ({ type: 'heading', attrs: { level }, content: [text(t)] })
export const row = (kind: 'bullet' | 'ordered' | 'todo', t: string, depth = 0, checked = false): Json => ({ type: 'flat_list_item', attrs: { kind, depth, checked }, content: [text(t)] })
export const numbers = (count: number, depth = 0): Json[] => Array.from({ length: count }, (_, i) => row('ordered', `Item ${i + 1}`, depth))
const pageBlock = (id: string): Json => ({ type: 'page', attrs: { page: id, title: `Page ${id}` } })
const code = (t: string): Json => ({ type: 'code_block', content: [text(t)] })
export const nested: Json[] = [
	row('bullet', 'Bullet'),
	row('bullet', 'Bullet indented', 1),
	row('bullet', 'Bullet indented again', 2),
	row('ordered', 'Numbered'),
	row('ordered', 'Numbered indented', 1),
	row('ordered', 'Numbered indented again', 2),
	row('todo', 'To-do'),
	row('todo', 'To-do indented', 1),
	row('todo', 'To-do checked', 2, true),
]
const cell = (type: string, t: string): Json => ({ type, content: [{ type: 'paragraph', content: [text(t)] }] })
const table: Json = {
	type: 'table',
	content: [
		{ type: 'table_row', content: [cell('table_header', 'Item'), cell('table_header', 'Weight')] },
		{ type: 'table_row', content: [cell('table_cell', 'Tent'), cell('table_cell', '1.2 kg')] },
	],
}
/** A small picture, drawn 320 wide. */
const picture = (color: string): Json => ({
	type: 'image',
	attrs: { src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120"><rect width="320" height="120" fill="${color}"/></svg>`)}`, alt: 'A block of color' },
})
export const callout = (...content: Json[]): Json => ({ type: 'callout', attrs: { kind: 'note' }, content })
export const toggle = (...content: Json[]): Json => ({ type: 'toggle', content: [{ type: 'toggle_summary', content: [text('Toggle')] }, ...content] })
export const columns = (...cols: Json[][]): Json => ({ type: 'column_list', content: cols.map((content) => ({ type: 'column', content })) })

export const everyBlock: Json[] = [
	p('The first paragraph.'),
	p('The second paragraph.'),
	h(1, 'Heading 1'),
	h(2, 'Heading 2'),
	h(3, 'Heading 3'),
	p('Under a heading.'),
	h(2, 'Lists'),
	...nested,
	...numbers(11),
	p('After a list.'),
	row('bullet', 'With blocks under it'),
	p('A paragraph under a row.', 1),
	code('const under = "a row";'),
	row('bullet', 'With code under it'),
	{ ...code('const under = "a row";'), attrs: { depth: 1 } },
	row('bullet', 'After the code'),
	pageBlock('one'),
	pageBlock('two'),
	p('After the pages.'),
	{ type: 'blockquote', content: [p('A quote.'), row('bullet', 'With a row')] },
	{ type: 'blockquote', content: [p('Another quote.')] },
	{ type: 'horizontal_rule' },
	callout(p('A callout.'), ...nested.slice(0, 3)),
	callout(p('Another callout.')),
	toggle(p('Inside.'), row('bullet', 'A row'), row('bullet', 'A row under it', 1)),
	toggle(p('Inside.')),
	columns([p('A column.'), ...numbers(2)], [p('The next column.'), ...nested.slice(0, 2)]),
	table,
	picture('teal'), // palette-data: a test picture's own color
	p('After the picture.'),
	{ type: 'horizontal_rule' },
	p('The last paragraph.'),
]
