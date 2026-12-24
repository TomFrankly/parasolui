/** Many marks and attributes as one step, beside the same ones taken one after another. */
import { describe, expect, it } from 'vitest';
import { toggleMark } from 'prosemirror-commands';
import { history, redo, redoDepth, undo, undoDepth } from 'prosemirror-history';
import type { Mark } from 'prosemirror-model';
import { AllSelection, EditorState, TextSelection, type Transaction } from 'prosemirror-state';
import { AttrStep, Step, Transform } from 'prosemirror-transform';
import { setBlockColor, setColor } from '../extensions/color';
import { toggle } from '../extensions/marks';
import { readPage, schema } from '../presets/page';
import { randomEdit, randomPage, Rng } from '../testing/arbitrary';
import { changedRange } from './changes';
import { addMark, removeMark, setAttributes, stepTogether, Together } from './together';

const { strong, em, code, textColor } = schema.marks;
const MARKS = [strong.create(), em.create(), code.create(), textColor.create({ color: 'red' }), textColor.create({ color: 'blue' })];

/** Steps for one page, each about any place on it: marks over a few letters or the whole page, attributes on any block. */
function someSteps(rng: Rng, state: EditorState): Step[] {
	const { doc } = state;
	const out: Step[] = [];
	for (let n = 1 + rng.int(6); n > 0; n--) {
		const [from, to] = [rng.int(doc.content.size + 1), rng.int(doc.content.size + 1)].sort((a, b) => a - b);
		// A mark on no letters is a step to ProseMirror, and nothing to do here.
		if (from === to) continue;
		const kind = rng.int(3);
		if (kind < 2) {
			const worked = new Transform(doc);
			if (kind) worked.addMark(from, to, rng.pick(MARKS));
			else worked.removeMark(from, to, rng.pick([strong, null, textColor, MARKS[1]]));
			// ProseMirror's own steps for it, as they were worked out for this page: none of them moves anything.
			out.push(...worked.steps);
		} else
			doc.nodesBetween(from, to, (node, pos) => {
				const name = rng.pick(['color', 'id', 'level', 'checked'].filter((key) => key in node.attrs));
				if (name && rng.chance(0.5)) out.push(new AttrStep(pos, name, rng.pick(['red', null, 2])));
				return !node.isTextblock;
			});
	}
	return out;
}

const seen = (s: EditorState) => ({ doc: s.doc.toJSON(), selection: s.selection.toJSON(), undo: undoDepth(s), redo: redoDepth(s) });

describe('many changes as one step', () => {
	it('make the same page, name the same places, and undo and redo the same, with other changes in between', () => {
		let undone = 0;
		for (let seed = 1; seed <= 150; seed++) {
			const rng = new Rng(seed);
			const { doc } = readPage(randomPage(rng, { most: 14 }));
			let one = EditorState.create({ doc, plugins: [history()] });
			let each = one;
			/** The same change to both. */
			const both = (tr: Transaction) => {
				const same = each.tr;
				for (const step of tr.steps) same.step(step);
				same.setMeta('addToHistory', tr.getMeta('addToHistory') ?? true).setTime(tr.time);
				one = one.apply(tr);
				each = each.apply(same);
			};
			for (let k = 0; k < 14; k++) {
				const what = rng.int(5);
				if (what < 2) {
					const steps = someSteps(rng, one);
					if (!steps.length) continue;
					const a = one.tr.step(new Together(steps)).setTime(k * 1000);
					const b = each.tr.setTime(k * 1000);
					for (const step of steps) b.step(step);
					expect(changedRange([a])).toEqual(changedRange([b]));
					one = one.apply(a);
					each = each.apply(b);
				} else if (what === 2) {
					// Someone else's change: what's undone later has moved, or gone.
					const tr = randomEdit(rng, one);
					if (tr) both(tr.setMeta('addToHistory', false));
				} else if (what === 3) {
					const tr = randomEdit(rng, one);
					if (tr) both(tr.setTime(k * 1000));
				} else {
					const run = rng.chance(0.7) ? undo : redo;
					const [a, b] = [run(one, (tr) => (one = one.apply(tr))), run(each, (tr) => (each = each.apply(tr)))];
					expect(a).toBe(b);
					if (a) undone++;
				}
				expect(seen(one), `seed ${seed}`).toEqual(seen(each));
			}
		}
		expect(undone).toBeGreaterThan(200);
	});

	it('are written as JSON and read back', () => {
		for (let seed = 1; seed <= 40; seed++) {
			const rng = new Rng(seed);
			const state = EditorState.create({ doc: readPage(randomPage(rng, { most: 10 })).doc });
			const steps = someSteps(rng, state);
			if (!steps.length) continue;
			const step = new Together(steps);
			const back = Step.fromJSON(schema, JSON.parse(JSON.stringify(step.toJSON())));
			expect(back).toBeInstanceOf(Together);
			expect(back.apply(state.doc).doc?.toJSON()).toEqual(step.apply(state.doc).doc?.toJSON());
			expect(step.invert(state.doc).apply(step.apply(state.doc).doc!).doc?.toJSON()).toEqual(state.doc.toJSON());
		}
	});

	it('fail as one when no place it names is there any more', () => {
		const { doc } = readPage({ type: 'doc', content: [{ type: 'paragraph' }] });
		const step = new Together([new AttrStep(40, 'color', 'red')]);
		expect(step.apply(doc).doc).toBeNull();
		expect(EditorState.create({ doc }).tr.maybeStep(step).doc).toBeNull();
	});
});

describe('a long selection', () => {
	const long = (n: number) =>
		readPage({ type: 'doc', content: Array.from({ length: n }, (_, i) => ({ type: 'paragraph', content: [{ type: 'text', text: `Line ${i} ` }, { type: 'text', text: 'said', marks: i % 3 ? [{ type: 'strong' }] : [{ type: 'code' }] }, { type: 'text', text: ' twice' }] })) }).doc;
	const all = (n: number, plugins = [history()]) => {
		const state = EditorState.create({ doc: long(n), plugins });
		return state.apply(state.tr.setSelection(new AllSelection(state.doc)));
	};

	it('takes one step, and a short one ProseMirror’s own', () => {
		for (const [n, steps] of [[200, 1], [5, 10]]) {
			const state = all(n);
			toggle('strong')(state, (tr) => {
				if (steps === 1) expect(tr.steps).toHaveLength(1);
				else expect(tr.steps.every((s) => !(s instanceof Together))).toBe(true);
			});
			setBlockColor(state.doc.children.map((_, i) => state.doc.children.slice(0, i).reduce((at, b) => at + b.nodeSize, 0)), 'red')(state, (tr) => expect(tr.steps).toHaveLength(steps === 1 ? 1 : n));
		}
	});

	it('gets what ProseMirror’s own commands give it, undone and done again', () => {
		const color = (name: 'red' | null) => (state: EditorState, dispatch?: (tr: Transaction) => void) => {
			const tr = state.tr.removeMark(state.selection.from, state.selection.to, textColor);
			if (name) tr.addMark(state.selection.from, state.selection.to, textColor.create({ color: name }));
			dispatch?.(tr.scrollIntoView());
			return true;
		};
		const pairs = [
			[toggle('strong'), toggleMark(strong, null, { removeWhenPresent: false })],
			[toggle('code'), toggleMark(code, null, { removeWhenPresent: false })],
			[setColor('textColor', 'red'), color('red')],
			[setColor('textColor', null), color(null)],
		] as const;
		for (const [ours, theirs] of pairs) {
			for (const [from, to] of [[0, Infinity], [3, 700], [200, 520]]) {
				let a = all(60);
				if (to < Infinity) a = a.apply(a.tr.setSelection(TextSelection.create(a.doc, from, to)));
				let b = a;
				// On, off, on again; then all of it taken back, and done again.
				for (let k = 0; k < 3; k++) {
					ours(a, (tr) => (a = a.apply(tr.setTime(k * 1000))));
					theirs(b, (tr) => (b = b.apply(tr.setTime(k * 1000))));
					expect(seen(a)).toEqual(seen(b));
				}
				for (const run of [undo, undo, undo, redo, redo, redo]) {
					run(a, (tr) => (a = a.apply(tr)));
					run(b, (tr) => (b = b.apply(tr)));
					expect(seen(a)).toEqual(seen(b));
				}
			}
		}
	});

	it('goes through the page once, however many blocks change', () => {
		/** Lists of blocks made for the page, as it's changed. */
		const made = (change: (tr: Transform) => void) => {
			const doc = long(300);
			let lists = 0;
			const { create } = doc.type;
			doc.type.create = function (...args) {
				lists++;
				return create.apply(this, args);
			};
			try {
				const tr = new Transform(doc);
				change(tr);
				const back = tr.steps[0].invert(doc);
				lists = 0;
				back.apply(tr.doc);
				expect(tr.steps).toHaveLength(1);
				return lists;
			} finally {
				doc.type.create = create;
			}
		};
		const size = long(300).content.size;
		const mark: Mark = strong.create();
		expect(made((tr) => addMark(tr, 0, size, mark))).toBe(1);
		expect(made((tr) => removeMark(tr, 0, size, strong))).toBe(1);
		expect(made((tr) => setAttributes(tr, 'color', long(300).children.map((_, i, blocks) => ({ pos: blocks.slice(0, i).reduce((at, b) => at + b.nodeSize, 0), value: 'red' }))))).toBe(1);
		expect(stepTogether(new Transform(long(3)), []).steps).toEqual([]);
	});

	it('goes through a long quote or table once too', () => {
		const lines = long(300).toJSON().content;
		const cell = (text: string) => ({ type: 'table_cell', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
		for (const [type, block] of [
			['blockquote', { type: 'blockquote', content: lines }],
			['table', { type: 'table', content: Array.from({ length: 300 }, (_, i) => ({ type: 'table_row', content: [cell(`a${i}`), cell('b')] })) }],
		] as const) {
			const { doc } = readPage({ type: 'doc', content: [{ type: 'paragraph' }, block, { type: 'paragraph' }] });
			const steps: Step[] = [];
			doc.descendants((node, pos) => {
				if (node.type.name === 'paragraph') steps.push(new AttrStep(pos, 'id', `id-${pos}`));
			});
			expect(steps.length).toBeGreaterThan(300);
			const each = new Transform(doc);
			for (const step of steps) each.step(step);
			const kind = schema.nodes[type];
			const { create } = kind;
			let lists = 0;
			kind.create = function (...args) {
				lists++;
				return create.apply(this, args);
			};
			try {
				const tr = stepTogether(new Transform(doc), steps);
				expect(lists).toBe(1);
				expect(tr.doc.eq(each.doc)).toBe(true);
				const back = tr.steps[0].invert(doc);
				expect(lists).toBe(2);
				expect(back.apply(tr.doc).doc!.eq(doc)).toBe(true);
			} finally {
				kind.create = create;
			}
		}
	});

	it('leaves out what ProseMirror would refuse: a place with no block, or in a list that breaks its own rules', () => {
		const text = schema.nodes.paragraph.create(null, schema.text('one'));
		const broken = schema.nodes.doc.create(null, [schema.nodes.column_list.create(null, text), text]);
		const inside = new AttrStep(1, 'color', 'red');
		const beside = new AttrStep(broken.child(0).nodeSize, 'color', 'red');
		expect(inside.apply(broken).doc).toBeNull();
		const got = new Together([inside, beside, new AttrStep(broken.content.size, 'color', 'red')]).apply(broken).doc!;
		expect(got.eq(beside.apply(broken).doc!)).toBe(true);
	});
});
