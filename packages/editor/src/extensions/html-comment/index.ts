/**
 * HTML comments as blocks: a comment alone on its lines (`<!--more-->`, `<!-- a note -->`) is kept
 * exactly as written and shown as a quiet marker, never as text. WordPress's `<!--more-->` (where
 * a post's excerpt ends) shows as a "Read more" line and `<!--nextpage-->` as "Page break"; any
 * other comment shows as "Comment" with its text. Selected, moved and deleted like a divider.
 *
 * Not in the page preset: an editor has them when its extensions include `htmlComment`
 * (PageEditor's `htmlComments`). Without it a comment's line is text, as all raw HTML in Markdown
 * is to this editor (it has no raw HTML block). The `/` menu's Read more places a `<!--more-->`.
 * No DOM or Svelte.
 */
import type { Node, NodeSpec } from 'prosemirror-model';
import type { Extension } from '../../core/extension';
import type { MarkdownRules } from '../../core/markdown';
import { insertBlock } from '../paragraph';

export const HTML_COMMENT = 'html_comment';

const OPENS = /^ {0,3}<!--/;

/** How many lines the comment starting at line `at` takes: it must end its last line. 0 when none does. */
export function commentLines(lines: readonly string[], at: number): number {
	if (!OPENS.test(lines[at] ?? '')) return 0;
	for (let i = at; i < lines.length; i++) {
		// The first `-->` ends it (on the first line, after the `<!--`).
		const from = i === at ? lines[i].indexOf('<!--') + 4 : 0;
		const end = lines[i].indexOf('-->', from);
		if (end < 0) continue;
		return lines[i].slice(end + 3).trim() ? 0 : i - at + 1;
	}
	return 0;
}

/** What is between a comment's `<!--` and `-->`, trimmed. */
export const commentText = (source: string): string => source.trim().replace(/^<!--/, '').replace(/-->$/, '').trim();

/** What the marker says: WordPress's two, or "Comment" and the comment's own text. */
export function commentMarker(source: string): { kind: 'more' | 'nextpage' | 'comment'; label: string; text: string } {
	const text = commentText(source);
	if (/^more\b/i.test(text)) return { kind: 'more', label: 'Read more', text: '' };
	if (/^nextpage$/i.test(text)) return { kind: 'nextpage', label: 'Page break', text: '' };
	return { kind: 'comment', label: 'Comment', text: text.replace(/\s+/g, ' ') };
}

const spec: NodeSpec = {
	group: 'block',
	atom: true,
	selectable: true,
	draggable: true,
	// Holds no text: the + line (insert-line) draws on its edges.
	holdsNoText: true,
	attrs: { source: { default: '<!---->' } },
	leafText: (node) => String(node.attrs.source),
	parseDOM: [{ tag: 'div[data-html-comment]', getAttrs: (dom) => ({ source: (dom as HTMLElement).getAttribute('data-html-comment') }) }],
	toDOM: (node: Node) => {
		const shown = commentMarker(String(node.attrs.source));
		return ['div', { class: 'pm-html-comment', 'data-html-comment': String(node.attrs.source), 'data-kind': shown.kind, contenteditable: 'false' }, ['span', { class: 'pm-html-comment-label' }, shown.label], ...(shown.text ? [['span', { class: 'pm-html-comment-text' }, shown.text]] : [])];
	},
};

export const htmlCommentMarkdown: MarkdownRules = {
	blocks: [
		{
			name: 'html-comment',
			// 90, with the host directives: before anything that could take a comment's inner lines.
			priority: 90,
			starts: (lines, at) => commentLines(lines, at) > 0,
			parse(lines, at, md) {
				const n = commentLines(lines, at);
				return n ? { node: md.schema.nodes[HTML_COMMENT].create({ source: lines.slice(at, at + n).join('\n') }), lines: n } : null;
			},
		},
	],
	write: { [HTML_COMMENT]: (node) => String(node.attrs.source) },
};

export const htmlComment: Extension = {
	name: 'html-comment',
	markdown: htmlCommentMarkdown,
	nodes: { [HTML_COMMENT]: spec },
	// Where a post's excerpt ends (WordPress's `<!--more-->`): the one marker a writer places by hand.
	slashItems: () => [
		{ id: 'read-more', group: 'Basic', icon: 'lucide:scissors-line-dashed', label: 'Read more', hint: '', words: 'more excerpt break teaser summary cut', run: insertBlock((s) => s.nodes[HTML_COMMENT].create({ source: '<!--more-->' })) },
	],
};
