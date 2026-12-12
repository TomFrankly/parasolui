/**
 * The page the section opens with: the editor's saved JSON, so nothing has to parse Markdown.
 * Placeholder copy: short and plain, to be rewritten.
 */

type Mark = 'strong' | 'em' | 'code'
type Inline = { type: 'text'; text: string; marks?: { type: Mark }[] }

const t = (text: string, ...marks: Mark[]): Inline => (marks.length ? { type: 'text', text, marks: marks.map((type) => ({ type })) } : { type: 'text', text })
const line = (...content: (Inline | string)[]) => content.map((c) => (typeof c === 'string' ? t(c) : c))

const paragraph = (...content: (Inline | string)[]) => ({ type: 'paragraph', content: line(...content) })
const heading = (level: number, text: string) => ({ type: 'heading', attrs: { level }, content: line(text) })
const item = (kind: 'bullet' | 'todo', checked: boolean, ...content: (Inline | string)[]) => ({
	type: 'flat_list_item',
	attrs: { kind, depth: 0, checked },
	content: line(...content),
})

export const TITLE = 'A page you can write in'

export const SAMPLE = {
	type: 'doc',
	content: [
		paragraph('Everything here is editable. Type ', t('/', 'code'), ' on a new line for blocks, or select text to format it.'),
		heading(2, 'Try it'),
		item('todo', true, 'Open the page'),
		item('todo', false, 'Add a block with ', t('/', 'code')),
		item('todo', false, 'Drag a block by its handle'),
		heading(2, 'Good to know'),
		item('bullet', false, t('Bold', 'strong'), ', ', t('italic', 'em'), ' and ', t('code', 'code'), ' are in the bar over a selection.'),
		item('bullet', false, 'Markdown works as you type: ', t('#', 'code'), ', ', t('-', 'code'), ', ', t('[]', 'code'), '.'),
		item('bullet', false, t('⌘Z', 'strong'), ' undoes anything.'),
		{ type: 'blockquote', content: [paragraph('Your changes stay in this browser. Reset page starts over.')] },
		{
			type: 'callout',
			attrs: { kind: 'tip', icon: { type: 'icon', name: 'lucide:lightbulb' } },
			content: [paragraph('Click a block’s handle for Turn into, Color, Duplicate and Delete.')],
		},
	],
}
