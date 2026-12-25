/** Where `pm-hide-selection` goes: on what the browser's caret or selection is in, while something else shows it, and on nothing else. */
import { expect, it } from 'vitest';
import { GapCursor } from 'prosemirror-gapcursor';
import { NodeSelection, TextSelection, type Selection } from 'prosemirror-state';
import { CellSelection } from 'prosemirror-tables';
import type { EditorView } from 'prosemirror-view';
import { hasBlockSelection, selectBlocks } from '../extensions/box-select';
import { readPage } from '../presets/page';
import { pageEditorExtensions } from '../presets/page-editor';
import { doc, editorWith, hr, img, p } from '../testing';
import { randomEdit, randomPage, Rng } from '../testing/arbitrary';
import { HIDE_ALL, HIDE_SELECTION } from './hidden-selection';

const select = (view: EditorView, selection: Selection) => view.dispatch(view.state.tr.setSelection(selection));

/** Every place of a kind on the page. */
function places(view: EditorView, wanted: (pos: number) => Selection | null): Selection[] {
	const out: Selection[] = [];
	view.state.doc.descendants((_node, pos) => {
		const selection = wanted(pos);
		if (selection) out.push(selection);
	});
	return out;
}

function randomSelection(rng: Rng, view: EditorView): void {
	const { doc } = view.state;
	const at = () => doc.resolve(rng.int(doc.content.size + 1));
	const kind = rng.int(6);
	if (kind === 0) select(view, TextSelection.between(at(), at()));
	else if (kind === 1) select(view, TextSelection.near(at()));
	else if (kind === 2) {
		const nodes = places(view, (pos) => (NodeSelection.isSelectable(doc.nodeAt(pos)!) ? NodeSelection.create(doc, pos) : null));
		if (nodes.length) select(view, rng.pick(nodes));
	} else if (kind === 3) {
		const cells = places(view, (pos) => (/table_(cell|header)/.test(doc.nodeAt(pos)!.type.name) ? CellSelection.create(doc, pos) : null));
		if (!cells.length) return;
		// From any cell to any other of its table: the ranges can start with either.
		const from = (rng.pick(cells) as CellSelection).$anchorCell;
		const table = cells.filter((c) => (c as CellSelection).$anchorCell.node(-1) === from.node(-1));
		select(view, new CellSelection(from, (rng.pick(table) as CellSelection).$anchorCell));
	} else if (kind === 4) {
		const gaps = places(view, (pos) => ((GapCursor as unknown as { valid($pos: unknown): boolean }).valid(doc.resolve(pos)) ? new GapCursor(doc.resolve(pos)) : null));
		if (gaps.length) select(view, rng.pick(gaps));
	} else {
		const tops: number[] = [];
		doc.forEach((_node, pos) => void tops.push(pos));
		selectBlocks(view, rng.chance(0.3) ? [] : tops.filter(() => rng.chance(0.3)));
	}
}

it('covers the selection while it’s shown some other way, and nothing it isn’t in', () => {
	const seen = { hidden: 0, page: 0, none: 0 };
	for (let seed = 1; seed <= 10; seed++) {
		const rng = new Rng(seed);
		const view = editorWith({ node: readPage(randomPage(rng, { most: 8 })).doc, tags: {} });
		// ProseMirror shows the selection a page opens with once it has focus.
		view.focus();
		for (let step = 0; step < 25; step++) {
			if (rng.chance(0.3)) {
				const tr = randomEdit(rng, view.state);
				if (tr) view.dispatch(tr);
			} else randomSelection(rng, view);
			const { state } = view;
			const { selection } = state;
			const said = `seed ${seed}, step ${step}, ${selection.constructor.name} ${selection.from}–${selection.to}`;
			const marked = [...view.dom.querySelectorAll(`.${HIDE_SELECTION}`)];
			const page = view.dom.classList.contains(HIDE_SELECTION);
			if (selection.visible && !hasBlockSelection(state)) {
				expect([page, marked.length], said).toEqual([false, 0]);
				seen.none++;
				continue;
			}
			seen.hidden++;
			if (page) seen.page++;
			// A node selected by itself has ProseMirror's class, whose own rule hides the same.
			const by = selection instanceof NodeSelection ? `.${HIDE_SELECTION}, .ProseMirror-selectednode` : `.${HIDE_SELECTION}`;
			const covered = (at: Node | null) => (at instanceof Element ? at : at?.parentElement)?.closest(by);
			// The caret takes its color from the element it's in: that one, or one around it, has the class.
			if (selection.empty) expect(covered(view.domAtPos(selection.from).node), said).toBeTruthy();
			// So has everything that's selected.
			else state.doc.nodesBetween(selection.from, selection.to, (node, pos) => {
				const dom = node.isLeaf && view.nodeDOM(pos);
				if (dom) expect(covered(dom), said).toBeTruthy();
			});
			// And only what the selection is in has it.
			for (const el of marked) {
				const from = view.posAtDOM(el, 0);
				const to = view.posAtDOM(el, el.childNodes.length);
				expect(from <= selection.to + 1 && to >= selection.from - 1, said).toBe(true);
			}
			expect(page, said).toBe(selection.$from.sharedDepth(selection.to) === 0 && (selection.empty || state.doc.resolve(selection.to).indexAfter(0) - state.doc.resolve(selection.from).index(0) > 1));
		}
	}
	expect(Math.min(seen.hidden, seen.none), JSON.stringify(seen)).toBeGreaterThan(40);
	expect(seen.page).toBeGreaterThan(4);
});

it('selecting a node by itself leaves its view alone, and the rest of the page', () => {
	let made = 0;
	const player = () => {
		made++;
		const dom = document.createElement('div');
		dom.append(document.createElement('iframe'));
		return { dom, update: () => false };
	};
	const view = editorWith(doc(p('one'), hr(), img('a.png'), p('two')), { extensions: [...pageEditorExtensions, { name: 'player', nodeViews: () => ({ horizontal_rule: player }) }] });
	const browser = document.getSelection()!;
	const page = () => [view.dom.classList.contains(HIDE_SELECTION), view.dom.classList.contains(HIDE_ALL)];
	expect(made).toBe(1);
	for (const i of [1, 2, 1]) {
		browser.setBaseAndExtent(view.dom, i, view.dom, i + 1);
		select(view, NodeSelection.create(view.state.doc, 4 + i));
		expect(page()).toEqual([false, false]);
	}
	select(view, TextSelection.create(view.state.doc, 2));
	expect(view.dom.querySelectorAll(`.${HIDE_SELECTION}`).length).toBe(0);
	expect(made).toBe(1);
});

it('hides what the browser still has selected somewhere else, and only then', () => {
	const view = editorWith(doc(p('one'), hr(), p('two')));
	const browser = document.getSelection()!;
	const first = view.dom.firstElementChild!;
	const whole = () => view.dom.classList.contains(HIDE_ALL);
	const rule = 5;
	browser.selectAllChildren(first);
	select(view, NodeSelection.create(view.state.doc, rule));
	expect(whole()).toBe(true);
	// On the selected block itself, or only a caret: nothing else to hide.
	browser.setBaseAndExtent(view.dom, 1, view.dom, 2);
	select(view, NodeSelection.create(view.state.doc, rule));
	expect(whole()).toBe(false);
	browser.selectAllChildren(first);
	select(view, new GapCursor(view.state.doc.resolve(rule)));
	expect(whole()).toBe(true);
	browser.collapse(first, 0);
	select(view, NodeSelection.create(view.state.doc, rule));
	expect(whole()).toBe(false);
	// Blocks selected in a box, with text the browser has selected in another.
	select(view, TextSelection.create(view.state.doc, rule + 3));
	browser.selectAllChildren(first);
	selectBlocks(view, [rule]);
	expect(whole()).toBe(true);
	selectBlocks(view, []);
	expect(whole()).toBe(false);
});
