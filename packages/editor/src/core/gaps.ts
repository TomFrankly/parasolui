/**
 * The gap above a block that depends on the block before it (editor-doc.css: list rows in a run sit
 * closer, the text under a heading sits closer, notes start under a rule): the block before it
 * says what it is with a class on this one, `pm-after-row` and the like, so the stylesheet keys
 * those gaps on the block itself and never on a `+` combinator.
 *
 * Chrome restyles every block a `+` rule could match whenever a block is put in or taken out
 * next to one its left side matches (every block, when the rule's right side has no class): one
 * Enter in a list row would restyle every row on the page. A class changes on one block, and
 * only that block is restyled.
 *
 * In the editor the classes are node decorations (`blockGapsPlugin`), built again only for the
 * blocks a change touched and the one after them; where blocks are drawn without the editor
 * (a page preview, the drag ghost), `drawGap` reads the block drawn before.
 */
import type { Node } from 'prosemirror-model';
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { spanFrom, type Span } from '../model/changes';
import { depthOf, nests } from '../model/depth';
import { decorateAll, forView, redecorate } from './decorations';

type Kind = {
	/** The class the next block gets. */
	after: string;
	/** True when an editor block is this kind. */
	node: (node: Node) => boolean;
	/** The same kind as drawn: its class or tag. */
	dom: string;
};

/** The kinds of block whose next block has a gap of its own; the stylesheet's gap rules name each `after` class. */
export const GAP_KINDS: readonly Kind[] = [
	{ after: 'pm-after-row', node: (n) => n.type.name === 'flat_list_item', dom: '.flat-list-item' },
	// A nested block other than a list row (the nest extension's `pm-nested`; rows draw their own depth).
	{ after: 'pm-after-nested', node: (n) => nests(n) && depthOf(n) > 0 && !n.type.spec.drawsDepth, dom: '.pm-nested' },
	{ after: 'pm-after-page', node: (n) => n.type.name === 'page', dom: '.pm-page' },
	{ after: 'pm-after-heading', node: (n) => n.type.name === 'heading' && [1, 2, 3].includes(Number(n.attrs.level)), dom: 'h1, h2, h3' },
	{ after: 'pm-after-footnote', node: (n) => n.type.name === 'footnote', dom: '.pm-footnote' },
];

/** The classes the block after `before` gets ('' for none). */
export const gapClasses = (before: Node): string =>
	GAP_KINDS.filter((k) => k.node(before))
		.map((k) => k.after)
		.join(' ');

/** Every block's gap classes in a span of the page, in quotes, callouts, toggles and cells too. */
function build(doc: Node, span: { from: number; to: number }): Decoration[] {
	const found: Decoration[] = [];
	doc.nodesBetween(span.from, span.to, (node, pos, parent, index) => {
		if (!node.isBlock) return false;
		const before = index > 0 && parent ? parent.child(index - 1) : null;
		const classes = before ? gapClasses(before) : '';
		if (classes) found.push(Decoration.node(pos, pos + node.nodeSize, { class: classes }));
		return !node.isTextblock;
	});
	return found;
}

/** A block's gap follows the block before it, so a change reaches the block after it too (a depth set alone marks only its own block). */
function widen(doc: Node, span: Span): Span {
	return spanFrom(doc, span.first, Math.min(span.last + 1, doc.childCount - 1));
}

export const blockGapsKey = new PluginKey<DecorationSet>('block-gaps');

/** The gap classes as node decorations, kept up to date by where each change happened. */
export const blockGapsPlugin = () =>
	new Plugin<DecorationSet>({
		key: blockGapsKey,
		state: {
			init: (_, state) => decorateAll(state.doc, build),
			apply: (tr, set) => redecorate(set, tr, build, widen),
		},
		props: { decorations: (state) => forView(blockGapsKey.getState(state)) },
	});

/** Gives a block drawn without the editor (`el`, already in place after the block drawn before it) its gap classes. */
export function drawGap(el: Element): void {
	const before = el.previousElementSibling;
	if (!before) return;
	for (const k of GAP_KINDS) if (before.matches(k.dom)) el.classList.add(k.after);
}
