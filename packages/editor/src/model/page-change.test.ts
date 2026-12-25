// What changed in a page since its last save, by block: put in the app's copy, it gives the page.
import { describe, expect, it } from 'vitest';
import type { Node } from 'prosemirror-model';
import { EditorState } from 'prosemirror-state';
import { readPage, schema } from '../presets/page';
import { randomEdit, randomPage, Rng } from '../testing/arbitrary';
import { isEmptyDoc } from './blocks';
import { pageChange, type PageChange } from './page-change';
import { docJSON, readNode } from './read';

const saved = (doc: Node): unknown[] | null => (isEmptyDoc(doc) ? null : (docJSON(doc).content as unknown[]));
const put = (blocks: unknown[], { from, to, blocks: its }: PageChange) => [...blocks.slice(0, from), ...its, ...blocks.slice(to)];

describe('pageChange', () => {
	it('put in the blocks before gives the blocks after, and starts and ends with one that changed', () => {
		let some = 0;
		for (let seed = 1; seed <= 150; seed++) {
			const rng = new Rng(seed);
			let state = EditorState.create({ doc: readPage(randomPage(rng, { most: 12 })).doc });
			for (let step = 0; step < 20; step++) {
				const had = state.doc;
				for (let k = rng.int(3); k >= 0; k--) {
					const tr = randomEdit(rng, state);
					if (tr && tr.doc.childCount) state = state.apply(tr);
				}
				const [before, now] = [saved(had), saved(state.doc)];
				const change = pageChange(before && had, now && state.doc, now ?? [])!;
				const what = `seed ${seed}, step ${step}`;
				expect(put(before ?? [], change), what).toEqual(now ?? []);
				if (change.blocks.length && change.to > change.from) {
					some++;
					const last = change.from + change.blocks.length - 1;
					expect(had.child(change.from).eq(state.doc.child(change.from)), what).toBe(false);
					expect(had.child(change.to - 1).eq(state.doc.child(last)), what).toBe(false);
				}
			}
		}
		expect(some).toBeGreaterThan(500);
	});
	it('says nothing changed for the same page, and can’t say it for the page’s own attributes', () => {
		const { doc } = readPage(randomPage(new Rng(3)));
		expect(pageChange(doc, doc, [])).toEqual({ from: doc.childCount, to: doc.childCount, blocks: [] });
		const wide = doc.type.create({ ...doc.attrs, unread: { wide: true } }, doc.content);
		expect(wide.attrs).not.toEqual(doc.attrs);
		expect(pageChange(doc, wide, saved(wide)!)).toBeUndefined();
		expect(pageChange(null, wide, saved(wide)!)).toBeUndefined();
	});
});

describe('a page read block for block says so', () => {
	const p = (text: string, id?: string) => ({ type: 'paragraph', ...(id && { attrs: { id } }), content: [{ type: 'text', text }] });
	const read = (...content: unknown[]) => !!readPage({ type: 'doc', content }).inPlace;
	it('as saved here', () => expect(read(p('One', 'a'), p('Two', 'b'))).toBe(true));
	it('not one whose blocks need ids, which it would save', () => expect(read(p('One', 'a'), p('Two'))).toBe(false));
	it('not one with two of the same id', () => expect(read(p('One', 'a'), p('Two', 'a'))).toBe(false));
	it('not one whose nested list became rows', () => {
		const item = (text: string, id: string) => ({ type: 'list_item', content: [p(text, id)] });
		expect(read(p('One', 'a'), { type: 'bullet_list', content: [item('x', 'b')] })).toBe(false);
	});
	it('not an empty one, which gets its first line', () => {
		expect(read()).toBe(false);
		expect(!!readPage(null).inPlace).toBe(false);
	});
	it('a document as made, only when it’s taken as it is', () => {
		const { doc } = readPage({ type: 'doc', content: [p('One', 'a')] });
		expect(readNode(schema, doc)).toMatchObject({ doc, inPlace: true });
		expect(readNode(schema, schema.node('doc', null, [schema.node('paragraph', null, [schema.text('One')])])).inPlace).toBeUndefined();
	});
});
