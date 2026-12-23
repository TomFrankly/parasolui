// What looks only at the blocks a change touched, against the plain way of looking at the whole page:
// the same answers after random changes to random pages.
import { Fragment, type Node } from 'prosemirror-model';
import { EditorState, TextSelection, type Transaction } from 'prosemirror-state';
import { fixTables } from 'prosemirror-tables';
import { Transform } from 'prosemirror-transform';
import { describe, expect, it } from 'vitest';
import { find, findKey, findMatches, findState, type Match } from '../extensions/find';
import { mayFixTables } from '../extensions/table/editing';
import { countWords, wordCountOf, wordsIn } from '../extensions/word-count';
import { pageExtensionsWith, pageSchemaWith, readPage } from '../presets/page';
import { randomEdit, randomPage, Rng } from '../testing/arbitrary';
import { nodesIn } from './blocks';
import { changedSpan } from './changes';
import { UNREAD, UNSUPPORTED_BLOCK, UNSUPPORTED_INLINE, type Json } from './migrate';
import { normalizeDoc, normalizeTr } from './normalize';
import { docJSON, readDoc } from './read';

/** Runs `check` on random pages, each changed `steps` times. */
function pages(seeds: number, steps: number, check: (rng: Rng, state: EditorState, tr: Transaction, what: string) => EditorState | undefined | void, plugins: EditorState['plugins'] = [], most = 10) {
	for (let seed = 1; seed <= seeds; seed++) {
		const rng = new Rng(seed);
		let state = EditorState.create({ doc: readPage(randomPage(rng, { most })).doc, plugins });
		for (let step = 0; step < steps; step++) {
			const tr = randomEdit(rng, state);
			if (!tr) continue;
			state = check(rng, state, tr, `seed ${seed}, step ${step}`) || state.apply(tr);
			if (!state.doc.childCount) break;
		}
	}
}

it('goes through the nodes between two places as nodesBetween does', () => {
	pages(60, 4, (rng, { doc }, _tr, what) => {
		const [from, to] = [rng.int(doc.content.size + 1), rng.int(doc.content.size + 1)].sort((a, b) => a - b);
		const into = rng.int(5);
		const seen = (walk: (visit: Parameters<typeof nodesIn>[3]) => void) => {
			const out: unknown[] = [];
			walk((node, pos, parent, index) => {
				out.push(node, pos, parent, index);
				return out.length % 5 !== into;
			});
			return out;
		};
		const here = seen((visit) => nodesIn(doc, from, to, visit));
		const there = seen((visit) => doc.nodesBetween(from, to, visit));
		expect(here.length, what).toBe(there.length);
		expect(here.every((x, i) => x === there[i]), what).toBe(true);
	});
});

describe('the normalizer', () => {
	it('puts right what a change broke, looking around it, as the whole page’s would', () => {
		pages(150, 6, (_rng, state, tr, what) => {
			const near = new Transform(tr.doc);
			normalizeTr(near, changedSpan([tr]) ?? undefined);
			const whole = normalizeDoc(tr.doc);
			expect(near.doc.eq(whole), `${what}: ${near.doc} for ${whole}`).toBe(true);
			return EditorState.create({ doc: whole, plugins: state.plugins });
		});
	});
});

describe('find', () => {
	it('has the matches of a new search, and the current one kept, after any change', () => {
		let some = 0;
		for (const [query, caseSensitive] of [['a', false], ['th', false], ['Zed', true], ['aa', false]] as const) {
			pages(25, 12, (rng, state, tr, what) => {
				if (findState(state).query !== query) state = state.apply(state.tr.setMeta(findKey, { query, caseSensitive }));
				else if (rng.chance(0.3)) state = state.apply(state.tr.setMeta(findKey, { index: rng.int(findState(state).matches.length || 1) }));
				const edit = randomEdit(rng, state);
				if (!edit) return state;
				const was = findState(state);
				const next = state.apply(edit);
				const now = findState(next);
				const fresh = findMatches(next.doc, query, caseSensitive);
				expect(now.matches, what).toEqual(fresh);
				// The current match: where the one before went, or the first one after it.
				const at = was.matches[was.index];
				const from = at ? edit.mapping.map(at.from, -1) : next.selection.from;
				const first = fresh.findIndex((m: Match) => m.to > from);
				expect(now.index, what).toBe(!fresh.length ? -1 : first < 0 ? 0 : first);
				some += fresh.length;
				return next;
			}, find.plugins!({} as never).map((p) => ('plugin' in p ? p.plugin : p)) as EditorState['plugins']);
		}
		expect(some).toBeGreaterThan(1000);
	});
});

describe('tables', () => {
	it('are checked whenever the library would find one to fix', () => {
		let fixed = 0;
		const { table, table_row, table_cell, paragraph } = readPage({ type: 'doc', content: [] }).doc.type.schema.nodes;
		const cell = (attrs: object | null) => table_cell.create(attrs, paragraph.create());
		const make = (rng: Rng, bad: boolean): Node => table.create(null, [table_row.create(null, [cell(null), cell(null)]), table_row.create(null, bad ? [cell(rng.chance(0.5) ? { colspan: 2 } : null)] : [cell(null), cell(null)])]);
		pages(150, 10, (rng, state, tr, what) => {
			// Now and then a table with a cell missing or too wide, put in or already there.
			if (rng.chance(0.3)) {
				const at = rng.int(tr.doc.childCount + 1);
				tr.insert(at === tr.doc.childCount ? tr.doc.content.size : [...Array(at).keys()].reduce((sum, i) => sum + tr.doc.child(i).nodeSize, 0), Fragment.from(Array.from({ length: 1 + rng.int(3) }, () => make(rng, rng.chance(0.5)))));
			}
			const next = state.apply(tr);
			const fix = fixTables(next, state);
			if (fix) {
				fixed++;
				expect(mayFixTables(state.doc, next.doc), what).toBe(true);
			}
			return next;
		});
		expect(fixed).toBeGreaterThan(50);
	});
});

describe('the word count', () => {
	it('is the whole page’s, and the selected text’s, after any change', () => {
		const words = (doc: Node): number => {
			let n = 0;
			doc.descendants((node) => (node.isTextblock ? ((n += wordsIn(node.textBetween(0, node.content.size, ' ', ' '))), false) : true));
			return n;
		};
		pages(60, 12, (rng, state, tr, what) => {
			let next = state.apply(tr);
			next = next.apply(next.tr.setSelection(TextSelection.between(next.doc.resolve(rng.int(next.doc.content.size + 1)), next.doc.resolve(rng.int(next.doc.content.size + 1)))));
			const { from, to } = next.selection;
			expect(wordCountOf(next), what).toEqual({ words: words(next.doc), selected: from === to ? 0 : wordsIn(next.doc.textBetween(from, to, ' ', ' ')) });
			expect(countWords(next.doc), what).toBe(words(next.doc));
			return next;
		});
	});
});

describe('the saved page', () => {
	type Attrs = Record<string, unknown>;
	/** `doc.toJSON()`, then each rule on its own pass over a copy. */
	function plainly(doc: Node): Json {
		const { blockAttrDefaults: unset, markAttrDefaults: unsetMarks } = doc.type.schema.cached as Record<string, Attrs>;
		const put = (json: Json, attrs: Attrs): Json => {
			const { attrs: _, ...rest } = json;
			return Object.keys(attrs).length ? { ...rest, attrs } : rest;
		};
		const putBack = (json: Json) => {
			const { [UNREAD]: unread, ...own } = json.attrs ?? {};
			return put(json, { ...own, ...(unread as Attrs | null) });
		};
		const withoutUnset = (json: Json, none: Attrs) => {
			const set = Object.entries(json.attrs ?? {}).filter(([k, v]) => k === 'id' || !(k in none) || v !== none[k]);
			return set.length === Object.keys(json.attrs ?? {}).length ? json : put(json, Object.fromEntries(set));
		};
		const write = (json: Json): Json => {
			if ((json.type === UNSUPPORTED_BLOCK || json.type === UNSUPPORTED_INLINE) && json.attrs?.json) return json.attrs.json as Json;
			let out = json;
			const marks = out.marks as Json[] | undefined;
			if (marks) out = { ...out, marks: marks.map((m) => withoutUnset(m.attrs && UNREAD in m.attrs ? putBack(m) : m, unsetMarks)) };
			if (out.attrs?.[UNREAD]) out = putBack(out);
			out = withoutUnset(out, unset);
			return Array.isArray(out.content) ? { ...out, content: out.content.map(write) } : out;
		};
		return write(doc.toJSON() as Json);
	}

	it('is the same text as writing it rule by rule, with what the schema lacks put back', () => {
		const schema = pageSchemaWith({ directives: true, htmlComments: true, footnotes: true });
		expect(pageExtensionsWith({ footnotes: true }).length).toBeGreaterThan(0);
		let kept = 0;
		for (let seed = 1; seed <= 250; seed++) {
			const rng = new Rng(seed);
			const json = randomPage(rng, { most: 12 }) as Json;
			// Attributes, marks and nodes the schema doesn't have.
			const spoil = (node: Json) => {
				if (node.type !== 'doc' && node.type !== 'text' && rng.chance(0.15)) node.attrs = { ...node.attrs, wide: rng.pick([true, null, 0, 'x']), ...(rng.chance(0.3) && { note: { a: [1, 2] } }) };
				for (const m of (node.marks ?? []) as Json[]) if (rng.chance(0.3)) m.attrs = { ...m.attrs, tone: rng.pick(['loud', null]) };
				if (node.type !== 'text' && rng.chance(0.04)) node.type = 'odd';
				node.content?.forEach(spoil);
			};
			spoil(json);
			const { doc } = readDoc(schema, json);
			const text = JSON.stringify(docJSON(doc));
			expect(text, `seed ${seed}`).toBe(JSON.stringify(plainly(doc)));
			if (text.includes('"tone"') && text.includes('"odd"')) kept++;
			// And once read again, still the same.
			expect(JSON.stringify(docJSON(readDoc(schema, JSON.parse(text)).doc)), `seed ${seed}, again`).toBe(text);
		}
		expect(kept).toBeGreaterThan(20);
	});
});
