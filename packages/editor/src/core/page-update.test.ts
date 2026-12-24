// A page drawn by the blocks a change touched, beside the same page drawn by ProseMirror's own whole
// update after each random change: the same DOM, and the same place in it for every place in the page.
import { NodeRange, type Node } from 'prosemirror-model';
import { Plugin, TextSelection } from 'prosemirror-state';
import { findWrapping } from 'prosemirror-transform';
import { Decoration, DecorationSet, EditorView } from 'prosemirror-view';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { find, findKey } from '../extensions/find';
import { pageEditorExtensions } from '../presets/page-editor';
import { readPage } from '../presets/page';
import { compose, doc, editorWith, h2, p, press, type, typeInDom } from '../testing';
import { randomEdit, randomPage, Rng } from '../testing/arbitrary';
import type { Extension } from './extension';
import { pageUpdate } from './page-update';

type Desc = { node?: Node; children: Desc[]; parent?: Desc; dirty: number; dom: globalThis.Node; size: number };
const pageOf = (view: EditorView) => (view as unknown as { docView: Desc }).docView;

/** Decorations no plugin of the kit's keeps by block: widgets between blocks, blocks marked, and now and then an inline one across blocks. */
const strange = () =>
	new Plugin({
		props: {
			decorations: ({ doc }) => {
				const out: Decoration[] = [];
				doc.forEach((node, pos, i) => {
					if (i % 7 === 3) out.push(Decoration.widget(pos, () => document.createElement('hr'), { key: `hr${i}`, side: i % 2 ? -1 : 1 }));
					if (i % 5 === 1) out.push(Decoration.node(pos, pos + node.nodeSize, { class: `n${i % 3}` }));
				});
				if (doc.childCount % 11 === 0) out.push(Decoration.inline(1, Math.min(60, doc.content.size), { class: 'wide' }));
				return DecorationSet.create(doc, out);
			},
		},
	});

/** An app's highlights and marks as most plugins keep them: mapped through each change, and now and then a few taken away and others put in. */
const mapped = (rng: Rng) => {
	const some = (doc: Node, chance: number) => {
		const out: Decoration[] = [];
		doc.descendants((node, pos) => {
			if (node.isTextblock && node.content.size > 2 && rng.chance(chance)) out.push(Decoration.inline(pos + 1, pos + 3, { class: `lit${rng.int(3)}` }));
			else if (node.isBlock && rng.chance(chance / 3)) out.push(Decoration.node(pos, pos + node.nodeSize, { class: 'lit-block' }));
		});
		return out;
	};
	const plugin: Plugin<DecorationSet> = new Plugin<DecorationSet>({
		state: {
			init: (_, { doc }) => DecorationSet.create(doc, some(doc, 0.6)),
			apply(tr, was) {
				const set = was.map(tr.mapping, tr.doc);
				return tr.getMeta('light') ? set.remove(set.find().filter(() => rng.chance(0.2))).add(tr.doc, some(tr.doc, 0.15)) : set;
			},
		},
		props: { decorations: (state) => plugin.getState(state) },
	});
	return plugin;
};

/** What shows, without the ids a menu counts up, and an element's classes in one order. */
const shown = (view: EditorView) =>
	view.dom.innerHTML
		.replace(/\bbits-c?\d+|\bc\d+-/g, 'id')
		.replace(/ class=""/g, '')
		.replace(/ class="([^"]+)"/g, (_, names: string) => ` class="${names.split(' ').sort().join(' ')}"`);

/** The view's own picture of the page, as lines: each thing drawn, inside what, its size, and whether it still waits to be drawn. */
function picture(view: EditorView): string[] {
	const out: string[] = [];
	const look = (d: Desc, depth: number) => {
		out.push(`${' '.repeat(depth)}${d.constructor.name} ${d.node?.type.name ?? ''} ${d.size} ${d.dirty}`);
		for (const child of d.children) {
			if (!child.parent) out.push('no parent');
			look(child, depth + 1);
		}
	};
	look(pageOf(view), 0);
	return out;
}

describe('a page drawn by the blocks a change touched', () => {
	const { from } = pageUpdate;
	beforeEach(() => void (pageUpdate.from = 0));
	afterEach(() => void (pageUpdate.from = from));

	const pages = (seed: number, extra?: Extension) => {
		const rng = new Rng(seed);
		const json = { type: 'doc', content: [...randomPage(rng, { most: 12 }).content!, ...randomPage(rng, { most: 12 }).content!] };
		const view = editorWith({ node: readPage(json).doc, tags: {} }, { extensions: [...pageEditorExtensions, find, ...(extra ? [extra] : [])] });
		const mount = document.createElement('div');
		document.body.append(mount);
		// ProseMirror's own view of the same state, with the same node views.
		const plain = new EditorView({ mount }, { ...view.props, state: view.state, dispatchTransaction: undefined });
		return { rng, view, plain };
	};
	const expectSame = (view: EditorView, plain: EditorView, what: string) => {
		plain.updateState(view.state);
		expect(shown(view), what).toBe(shown(plain));
		expect(picture(view), what).toEqual(picture(plain));
		const page = pageOf(view);
		const blocks = page.children.filter((d) => d.node);
		expect(blocks.length, what).toBe(view.state.doc.childCount);
		expect(blocks.every((d, i) => d.parent === page && d.node!.eq(view.state.doc.child(i)) && (d.dom as globalThis.Node).parentNode === view.dom), what).toBe(true);
	};

	it('shows the same after typing, edits, highlights and input methods', async () => {
		pageUpdate.short = pageUpdate.whole = 0;
		for (let seed = 1; seed <= 14; seed++) {
			const { rng, view, plain } = pages(seed);
			for (let step = 0; step < 30; step++) {
				const caret = () => view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(rng.int(view.state.doc.content.size)))));
				const op = rng.pick(['edit', 'edit', 'edit', 'type', 'dom', 'compose', 'press', 'find', 'undo']);
				if (op === 'edit') {
					const tr = randomEdit(rng, view.state);
					if (tr) view.dispatch(tr);
				} else if (op === 'type') (caret(), type(view, rng.pick(['a', '- ', 'b c'])));
				else if (op === 'dom') {
					caret();
					if (view.state.selection.empty && view.state.selection.$from.parent.isTextblock) typeInDom(view, 'q');
				} else if (op === 'compose') (caret(), await compose(view, ['n', 'に', 'にほ']));
				else if (op === 'press') (caret(), press(view, rng.pick(['Enter', 'Backspace', 'Tab', 'Shift-Tab', 'Delete'])));
				else if (op === 'undo') press(view, rng.pick(['Mod-z', 'Mod-z', 'Mod-Shift-z']));
				else view.dispatch(view.state.tr.setMeta(findKey, { query: rng.pick(['a', 'the', '']) }));
				expectSame(view, plain, `seed ${seed}, step ${step} (${op})`);
			}
			plain.destroy();
		}
		// Nearly all of them were drawn the short way.
		expect(pageUpdate.short).toBeGreaterThan(pageUpdate.whole * 3);
	}, 30_000);

	it('shows the same with an app’s own widgets and highlights between and across blocks', () => {
		for (let seed = 101; seed <= 112; seed++) {
			const { rng, view, plain } = pages(seed, { name: 'strange', plugins: () => [strange()] });
			for (let step = 0; step < 25; step++) {
				const tr = randomEdit(rng, view.state);
				if (tr) view.dispatch(tr);
				expectSame(view, plain, `seed ${seed}, step ${step}`);
			}
			plain.destroy();
		}
	}, 30_000);

	it('shows the same with highlights mapped through several blocks being wrapped, and changed after', () => {
		for (let seed = 201; seed <= 212; seed++) {
			const { rng, view, plain } = pages(seed, { name: 'mapped', plugins: () => [mapped(new Rng(seed))] });
			for (let step = 0; step < 25; step++) {
				const { doc, tr, schema } = view.state;
				const op = rng.pick(['wrap', 'edit', 'light', 'light']);
				if (op === 'wrap') {
					const from = rng.int(doc.childCount);
					const to = Math.min(doc.childCount - 1, from + 1 + rng.int(5));
					const at = (i: number) => Array.from({ length: i }, (_, k) => doc.child(k).nodeSize).reduce((a, b) => a + b, 0);
					const range = new NodeRange(doc.resolve(at(from)), doc.resolve(at(to + 1)), 0);
					const into = findWrapping(range, schema.nodes[rng.pick(['blockquote', 'callout'])]);
					if (into) view.dispatch(tr.wrap(range, into));
				} else if (op === 'edit') {
					const some = randomEdit(rng, view.state);
					if (some) view.dispatch(some);
				} else view.dispatch(tr.setMeta('light', true));
				expectSame(view, plain, `seed ${seed}, step ${step} (${op})`);
			}
			plain.destroy();
		}
	}, 30_000);

	it('asks nothing of the blocks a letter doesn’t change', () => {
		const { view } = pages(1);
		const { state } = view;
		const at = TextSelection.near(state.doc.resolve(state.doc.content.size), -1);
		view.dispatch(state.tr.setSelection(at));
		type(view, 'a');
		const drawn = [...view.dom.children];
		const asked: number[] = [];
		const sets = (pageOf(view) as unknown as { innerDeco: { members: DecorationSet[] } }).innerDeco;
		const { forChild } = Object.getPrototypeOf(sets) as { forChild(offset: number, node: Node): unknown };
		Object.getPrototypeOf(sets).forChild = function (offset: number, node: Node) {
			asked.push(offset);
			return forChild.call(this, offset, node);
		};
		try {
			type(view, 'b');
		} finally {
			Object.getPrototypeOf(sets).forChild = forChild;
		}
		expect(asked.length).toBe(1);
		expect([...view.dom.children]).toEqual(drawn);
	});

	/** A page of `n` lines, `card` first when it has one. */
	const long = (n: number, options = {}) => editorWith(doc(...Array.from({ length: n }, (_, i) => p(`Line ${i}`))), options);
	const lines = (view: EditorView) => [...view.dom.children].map((el) => el.textContent);

	it('draws the whole page after a block’s own code threw in the middle of a change', () => {
		pageUpdate.from = 100;
		let throws = false;
		const cards = new Plugin({
			props: {
				nodeViews: {
					heading: (node: Node) => {
						const dom = document.createElement('h2');
						return { dom, contentDOM: dom, update: (next: Node) => { if (throws) throw new Error('the card’s own'); return next.type === node.type; } };
					},
				},
			},
		});
		const view = editorWith(doc(h2('Card'), ...Array.from({ length: 150 }, (_, i) => p(`Line ${i}`))), { extensions: [...pageEditorExtensions, { name: 'cards', plugins: () => [cards] }] });
		const far = view.state.doc.child(100);
		let at = 0;
		for (let i = 0; i < 100; i++) at += view.state.doc.child(i).nodeSize;
		throws = true;
		expect(() => view.dispatch(view.state.tr.insertText('!', at + 1 + far.content.size).insertText('A ', 1))).toThrow('the card’s own');
		throws = false;
		view.dispatch(view.state.tr.insertText('B ', 1));
		expect(lines(view)).toEqual(view.state.doc.children.map((n) => n.textContent));
		expect(lines(view)[100]).toBe('Line 99!');
		// And by the blocks a change touches again after that.
		const { short } = pageUpdate;
		view.dispatch(view.state.tr.insertText('C ', 1));
		expect(pageUpdate.short).toBe(short + 1);
	});

	it.each([50, 52])('puts every block back when something else took one off a page only read (block %i)', (gone) => {
		pageUpdate.from = 100;
		const view = long(150);
		view.setProps({ editable: () => false });
		view.dom.children[gone].remove();
		let at = 0;
		for (let i = 0; i < 51; i++) at += view.state.doc.child(i).nodeSize;
		view.updateState(view.state.apply(view.state.tr.insert(at, view.state.doc.type.schema.node('paragraph', null, view.state.schema.text('New')))));
		expect(lines(view)).toContain('New');
		expect(lines(view)).toEqual(view.state.doc.children.map((n) => n.textContent));
	});
});
