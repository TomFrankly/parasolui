/**
 * Footnote numbers: a footnote's number is where its first reference comes in the page, so
 * moving, adding or deleting a reference renumbers every one after it.
 *
 *  - Drawn: each reference shows its number (a node decoration the reference's view reads), each
 *    note its number as a button back to the reference, and a note nothing refers to is marked
 *    unused and has no number.
 *  - Kept: footnotes with number labels (`[^3]`) are relabelled to the number they show, in the same
 *    undo step as the change, so the Markdown reads `[^1]`, `[^2]`, … in order. A named label
 *    (`[^grid]`) is kept as it is.
 *
 * Only a change that touches a reference or a note works anything out again; typing elsewhere
 * maps the decorations.
 */
import type { Node } from 'prosemirror-model';
import { Plugin, PluginKey, type Transaction } from 'prosemirror-state';
import { Decoration } from 'prosemirror-view';
import { decorateAll, forView, movedWith, type BlockDecorations } from '../../core/decorations';
import { footnoteOrder } from '../../markdown/nodes/footnote';
import { nodesIn } from '../../model/blocks';
import { changesIn } from '../../model/together';
import { isFootnote, isFootnoteRef } from './schema';

export { footnoteOrder };

/** True when a footnote node is in `from`..`to` of `doc`. */
function hasFootnote(doc: Node, from: number, to: number): boolean {
	let found = false;
	nodesIn(doc, Math.max(0, from), Math.min(to, doc.content.size), (n) => {
		if (found) return false;
		if (isFootnoteRef(n) || isFootnote(n)) found = true;
		return !found;
	});
	return found;
}

/** True when a transaction added, removed, moved or changed a reference or a note. */
export function touchesFootnotes(tr: Transaction): boolean {
	for (let i = 0; i < tr.steps.length; i++) {
		const before = tr.docs[i];
		const after = i + 1 < tr.docs.length ? tr.docs[i + 1] : tr.doc;
		let hit = false;
		tr.steps[i].getMap().forEach((oldFrom, oldTo, newFrom, newTo) => {
			hit ||= hasFootnote(before, oldFrom, oldTo) || hasFootnote(after, newFrom, newTo);
		});
		// A step that moves nothing (an attribute set) names its place.
		for (const step of hit ? [] : changesIn(tr.steps[i])) {
			const s = step as unknown as { pos?: number };
			if (typeof s.pos === 'number') hit ||= isFootnoteRef(after.nodeAt(s.pos)) || isFootnote(after.nodeAt(s.pos));
		}
		if (hit) return true;
	}
	return false;
}

/** The number each label shows (1 and on, by first reference), and the labels of notes nothing refers to. */
export type Numbers = { order: string[]; number: (label: unknown) => number };

export const numbersOf = (doc: Node): Numbers => {
	const order = footnoteOrder(doc);
	const numbers = new Map(order.map((label, k) => [label, k + 1]));
	return { order, number: (label) => numbers.get(String(label)) ?? 0 };
};

const NUMBER = /^\d+$/;

/**
 * The relabelling that makes every number label the number it shows: referenced ones by their
 * order, then notes nothing refers to after them. Empty when every label already is.
 */
export function relabelling(doc: Node): Map<string, string> {
	const { order, number } = numbersOf(doc);
	const out = new Map<string, string>();
	order.forEach((label, k) => {
		if (NUMBER.test(label) && label !== String(k + 1)) out.set(label, String(k + 1));
	});
	// Unreferenced notes with number labels go after, keeping their order, clear of the numbers above.
	let next = order.length;
	doc.descendants((n) => {
		if (isFootnote(n)) {
			const label = String(n.attrs.label);
			if (NUMBER.test(label) && !number(label)) {
				next++;
				if (label !== String(next)) out.set(label, String(next));
			}
			return false;
		}
		return !n.isTextblock;
	});
	return out;
}

/** Applies a relabelling to `tr`'s document: every reference and note with an old label gets its new one. */
export function relabel(tr: Transaction, map: Map<string, string>): Transaction {
	tr.doc.descendants((n, pos) => {
		if ((isFootnoteRef(n) || isFootnote(n)) && map.has(String(n.attrs.label))) tr.setNodeMarkup(pos, null, { ...n.attrs, label: map.get(String(n.attrs.label)) });
	});
	return tr;
}

/** Builds the back button drawn at a note's start. */
function backButton(label: string, n: number) {
	return () => {
		const b = document.createElement('button');
		b.type = 'button';
		b.className = 'pm-footnote-back';
		b.contentEditable = 'false';
		b.tabIndex = -1;
		b.textContent = String(n);
		b.dataset.footnoteBack = label;
		b.setAttribute('aria-label', `Back to reference ${n}`);
		return b;
	};
}

function decorations(doc: Node): Decoration[] {
	const { number } = numbersOf(doc);
	const decos: Decoration[] = [];
	doc.descendants((n, pos) => {
		if (isFootnoteRef(n)) {
			const k = number(n.attrs.label);
			decos.push(Decoration.node(pos, pos + 1, { 'data-n': String(k) }, { n: k }));
		} else if (isFootnote(n)) {
			const k = number(n.attrs.label);
			if (!k) decos.push(Decoration.node(pos, pos + n.nodeSize, { class: 'pm-footnote-unused' }));
			else decos.push(Decoration.node(pos, pos + n.nodeSize, { 'data-n': String(k) }), Decoration.widget(pos + 1, backButton(String(n.attrs.label), k), { side: -1, ignoreSelection: true, key: `fn-${n.attrs.label}-${k}` }));
			return false;
		}
		return true;
	});
	return decos;
}

export const footnoteNumbersKey = new PluginKey<BlockDecorations>('footnote-numbers');

/** The number a reference shows, from its node decorations (the reference's view, view.ts). */
export const numberIn = (decorations: readonly Decoration[]): number => {
	for (const d of decorations) {
		const n = (d.spec as { n?: number }).n;
		if (typeof n === 'number') return n;
	}
	return 0;
};

/** The numbers, drawn; number labels kept in step with them. */
export function footnoteNumbersPlugin(): Plugin<BlockDecorations> {
	return new Plugin<BlockDecorations>({
		key: footnoteNumbersKey,
		state: {
			init: (_c, state) => decorateAll(state.doc, decorations),
			apply: (tr, set) => (!tr.docChanged ? set : touchesFootnotes(tr) ? decorateAll(tr.doc, decorations) : movedWith(set, tr, decorations)),
		},
		props: { decorations: (state) => forView(footnoteNumbersKey.getState(state)) },
		appendTransaction(trs, _old, state) {
			if (!trs.some((tr) => tr.docChanged && touchesFootnotes(tr))) return null;
			const map = relabelling(state.doc);
			if (!map.size) return null;
			return relabel(state.tr, map);
		},
	});
}
