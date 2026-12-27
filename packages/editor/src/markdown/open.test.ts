// A Markdown file open in an editor (openMarkdown): a save changes the lines of the blocks edited
// and no others, and the file reads as the whole page's writer would have it read.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Node } from 'prosemirror-model';
import { EditorState, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { reloadDoc } from '../core/reload';
import { withIds } from '../model/ids';
import { normalizeDoc } from '../model/normalize';
import { readNode } from '../model/read';
import { Rng, randomEdit } from '../testing/arbitrary';
import { docsSchema as schema } from '../testing/markdown-nodes';
import { fromMarkdown, markdownFormat, openMarkdown, writeMarkdown } from '.';
import { isNote } from './nodes/footnote';
import type { ReadOptions } from './read';
import { rulesOf } from './rules';

/** The page after the text `from`, wherever it is, became `to`. */
function typed(doc: Node, from: string, to: string): Node {
	let tr = EditorState.create({ doc }).tr;
	doc.descendants((node, pos) => {
		const at = node.isText ? node.text!.indexOf(from) : -1;
		if (at >= 0 && !tr.docChanged) tr = tr.insertText(to, pos + at, pos + at + from.length);
	});
	expect(tr.docChanged).toBe(true);
	return tr.doc;
}

/** The page with the block at `at` taken out, or `by` in for it. */
const without = (doc: Node, at: number, by: Node[] = []) => doc.type.create(null, [...doc.children.slice(0, at), ...by, ...doc.children.slice(at + 1)]);
const paragraph = (text: string, id?: string) => schema.nodes.paragraph.create({ id }, text ? schema.text(text) : null);

/** What the file says after an edit. */
function saved(file: string, edit: (doc: Node) => Node, options: ReadOptions = {}) {
	const open = openMarkdown(file, schema, options);
	return open.write(edit(open.doc));
}

const STYLED = [
	'---', 'title: A', '---', '', '', 'A title', '===', '', '', '', '* one', '* two', '    + under two', '', '',
	'~~~js', 'let a', '~~~', 'right under the code  ', 'and on', '', '***', '', '| a | b |', '|---|:-:|', '| *x* | 2 |', '', '> said', '> twice', '', '', '',
].join('\n');

describe('openMarkdown', () => {
	afterEach(() => vi.restoreAllMocks());

	it('changes only the lines of the block edited, whatever the style of the rest', () => {
		expect(saved(STYLED, (doc) => typed(doc, 'under two', 'below two'))).toBe(STYLED.replace('under two', 'below two'));
		expect(saved(STYLED, (doc) => typed(doc, 'let a', 'let b'))).toBe(STYLED.replace('~~~js\nlet a\n~~~', '```js\nlet b\n```'));
		expect(saved(STYLED, (doc) => typed(doc, 'said', 'told'))).toBe(STYLED.replace('> said\n> twice', '> told twice'));
	});

	it('gives the file back for a page that says the same', () => {
		const open = openMarkdown(STYLED, schema);
		expect(open.doc.eq(withIds(open.doc))).toBe(true);
		expect(open.write(open.doc)).toBe(STYLED);
		expect(open.write(schema.nodeFromJSON(open.doc.toJSON()))).toBe(STYLED);
		expect(readNode(schema, fromMarkdown(STYLED, schema)).doc.eq(readNode(schema, fromMarkdown(open.write(open.doc), schema)).doc)).toBe(true);
	});

	it('brings the text back with an undo, through any saves between', () => {
		const open = openMarkdown(STYLED, schema);
		const one = typed(open.doc, 'let a', 'let b');
		const two = without(one, 3);
		expect(open.write(one)).not.toBe(STYLED);
		expect(open.write(two)).not.toContain('* two');
		expect(open.write(one)).toContain('* one\n* two\n    + under two\n');
		expect(open.write(open.doc)).toBe(STYLED);
	});

	it('keeps the style of a file that changed on disk, whose blocks the editor has under other ids', () => {
		const first = openMarkdown(STYLED, schema);
		// As much of an editor as taking a page in needs (this schema has no DOM).
		let state = EditorState.create({ doc: first.doc });
		const view = { get state() { return state; }, dispatch(tr: Transaction) { state = state.apply(tr); } };
		for (const file of [STYLED.replace('* one', '* one, and more').replace('***', '***\n\nNew.'), `New first.\n\n${STYLED.replace(/^---[^]*?---\n\n\n/, '')}`]) {
			const open = openMarkdown(file, schema);
			expect(reloadDoc(view as unknown as EditorView, open.doc)).toBe(true);
			expect(open.write(view.state.doc)).toBe(file);
			const { doc } = view.state;
			expect(open.write(typed(doc, 'said', 'told'))).toBe(file.replace('> said\n> twice', '> told twice'));
			expect(open.write(typed(doc, 'two', 'three'))).toBe(file.replace('* two', '* three'));
			expect(open.write(doc)).toBe(file);
		}
	});

	it('and of a page whose blocks have no ids', () => {
		const plain = (doc: Node) => fromMarkdown(writeMarkdown(doc), schema);
		const file = '* a\n* b\n\n\n\nTitle\n===\n\nlast\n';
		expect(saved(file, (doc) => without(plain(doc), 1, [without(plain(doc), 0).child(0), paragraph('new')]))).toBe('* a\n* b\n\nnew\n\n\n\nTitle\n===\n\nlast\n');
	});

	it('takes no block for another where lines of theirs read alike', () => {
		// The code has no end: the next one's first line would be it, and its last line would begin a third.
		const open = openMarkdown('# Notes\n\n```', schema);
		const two = withIds(open.doc.type.create(null, [...open.doc.children, schema.nodes.code_block.create()]));
		const three = withIds(open.doc.type.create(null, [...two.children, paragraph('x')]));
		for (const doc of [two, three]) expect(readNode(schema, fromMarkdown(open.write(doc), schema)).doc.children.map(String)).toEqual(doc.children.map(String));
	});

	it('keeps line endings, a byte order mark, front matter and the last lines', () => {
		const windows = `\uFEFF${STYLED.replace(/\n/g, '\r\n')}`;
		expect(saved(windows, (doc) => typed(doc, 'under two', 'below two'))).toBe(windows.replace('under two', 'below two'));
		// Every line of a block written again ends as the file's do.
		expect(saved(windows, (doc) => typed(doc, 'let a', 'let b'))).toBe(windows.replace('~~~js\r\nlet a\r\n~~~', '```js\r\nlet b\r\n```'));
		expect(saved(windows, (doc) => typed(doc, 'let a', 'let b\nlet c'))).toContain('\r\nlet b\r\nlet c\r\n');
		const mixed = 'a\r\n\r\n* b\n* c\r\n\nd';
		expect(saved(mixed, (doc) => typed(doc, 'c', 'e'))).toBe('a\r\n\r\n* b\n* e\r\n\nd');
		expect(saved('a\r\rb\r', (doc) => typed(doc, 'b', 'c'))).toBe('a\r\rc\r');
		expect(saved(STYLED, (doc) => typed(doc, 'title: A', 'title: B'))).toBe(STYLED.replace('title: A', 'title: B'));
		expect(saved(STYLED, (doc) => without(doc, 0)).startsWith('A title\n===\n')).toBe(true);
		expect(saved('', (doc) => without(doc, 0, [paragraph('new')]))).toBe('new');
		expect(openMarkdown(windows, schema).write(null)).toBe(openMarkdown(windows, schema).write(schema.node('doc', null, [paragraph('')])));
	});

	it('writes a block again where its own text would now say something else', () => {
		// The second row begins the list, at 1 (the first had said 3); the third goes on from it as it was.
		expect(saved('3. a\n3. b\n3. c\n', (doc) => without(doc, 0))).toBe('1. b\n3. c\n');
		expect(saved('x\n\n1) a\n1) b\n', (doc) => without(doc, 1))).toBe('x\n\n1) b\n');
		// Two paragraphs that only a rule kept apart, and one that would be a row's text.
		expect(saved('a\n***\nb\n', (doc) => without(doc, 1))).toBe('a\n\nb\n');
		expect(saved('* a\n***\nb\n', (doc) => without(doc, 1))).toBe('* a\n\nb\n');
		// A paragraph over dashes would be a heading.
		expect(saved('a\n\n# h\n---\nb\n', (doc) => without(doc, 1))).toBe('a\n\n---\nb\n');
	});

	it('follows references: a link is written out once its address is edited', () => {
		const file = '__See__ [the site][s] or [s].\n\n* other [s]\n\n[s]: https://a.com\n';
		expect(saved(file, (doc) => typed(doc, 'other', 'more'))).toBe(file.replace('other [s]', 'more [s][s]'));
		expect(saved(file, (doc) => typed(doc, 'https://a.com', 'https://b.com'))).toBe('**See** [the site](https://a.com) or [s](https://a.com).\n\n* other [s](https://a.com)\n\n[s]: https://b.com\n');
	});

	it('leaves footnotes where the file has them', () => {
		const file = '__One__[^a] two.\n\n[^a]: The note.\n\n* row\n* row\n';
		expect(saved(file, (doc) => typed(doc, 'two', 'three'))).toBe(file.replace('__One__[^a] two', '**One**[^a] three'));
		expect(saved(file, (doc) => typed(doc, 'The note', 'A note'))).toBe(file.replace('The note', 'A note'));
	});

	it('reads what could end something begun far above', () => {
		const file = `<!-- begun\n\n${'* row\n\n'.repeat(20)}last\n`;
		const doc = openMarkdown(file, schema).doc;
		const out = saved(file, () => without(doc, doc.childCount - 1, [paragraph('--> last')]));
		expect(readNode(schema, fromMarkdown(out, schema)).doc.childCount).toBe(readNode(schema, fromMarkdown(writeMarkdown(typed(doc, 'last', '--> last')), schema)).doc.childCount);
	});

	it('writes the whole file where a rule makes several blocks of one, or something goes wrong', () => {
		const { settle } = rulesOf(schema);
		const own = (blocks: Node[]) => blocks;
		settle.push(own);
		try {
			const open = openMarkdown(STYLED, schema);
			const edited = typed(open.doc, 'let a', 'let b');
			expect(open.write(open.doc)).toBe(STYLED);
			expect(open.write(edited)).toBe(writeMarkdown(edited, { format: markdownFormat(STYLED) }));
		} finally {
			settle.splice(settle.indexOf(own), 1);
		}
	});

	it('writes the whole file where the app puts the page in its own order first, or a block can’t be written in part', () => {
		const { prepare, write } = rulesOf(schema);
		const last = (doc: Node) => doc.type.create(null, [...doc.children].reverse());
		prepare.push(last);
		try {
			expect(saved('* a\n\nb\n', (doc) => typed(doc, 'b', 'c'))).toBe('- a\n\nc\n');
		} finally {
			prepare.splice(prepare.indexOf(last), 1);
		}
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const kept = write.get('paragraph')!;
		const open = openMarkdown('* a\n\nb\n', schema);
		write.set('paragraph', (): never => {
			write.set('paragraph', kept);
			throw new Error('not now');
		});
		try {
			expect(open.write(typed(open.doc, 'b', 'c'))).toBe('- a\n\nc\n');
			expect(warn).toHaveBeenCalledOnce();
			// The next save is in part again.
			expect(open.write(typed(open.doc, 'b', 'd'))).toBe('* a\n\nd\n');
		} finally {
			write.set('paragraph', kept);
		}
	});

	it('opens a long file quickly, whatever its lines end in', () => {
		const start = performance.now();
		const file = `${'word\r'.repeat(20_000)}\n`;
		expect(openMarkdown(file, schema).write(openMarkdown(file, schema).doc)).toBe(file);
		// Looked through again from every line, it takes seconds.
		expect(performance.now() - start).toBeLessThan(1500);
	});

	it('writes and reads what changed, however long the page is', () => {
		const { write } = rulesOf(schema);
		const kept = write.get('paragraph')!;
		const counted = vi.fn(kept);
		write.set('paragraph', counted);
		try {
			const calls = [200, 2000].map((n) => {
				const open = openMarkdown(Array.from({ length: n }, (_, i) => `Paragraph ${i} of it.`).join('\n\n'), schema);
				counted.mockClear();
				open.write(typed(open.doc, 'Paragraph 77 of', 'Paragraph 77, of'));
				return counted.mock.calls.length;
			});
			expect(calls[0]).toBe(calls[1]);
			expect(calls[0]).toBeLessThan(4);
		} finally {
			write.set('paragraph', kept);
		}
	});
});

// Random files in every style, random edits, and the file each save leaves.
const WORDS = ['alpha', 'beta gamma', 'the *end*', '_soft_', '__bold__ x', '`code`', '[ref]', '[a link][ref]', 'see[^1]', 'and[^note]', 'https://e.com/a', 'naïve 日本', '&amp;', '[x](y.md)'];

function randomFile(rng: Rng): string {
	const words = () => Array.from({ length: 1 + rng.int(4) }, () => rng.pick(WORDS)).join(' ');
	const list = () => {
		const [bullet, step] = [rng.pick(['-', '*', '+', '1.', '3)', '* [x]']), rng.pick([2, 3, 4])];
		let depth = 0;
		return Array.from({ length: 1 + rng.int(5) }, (_, k) => `${' '.repeat((depth = k ? Math.max(0, depth + rng.int(3) - 1) : 0) * step)}${bullet} ${words()}`).join(rng.chance(0.15) ? '\n\n' : '\n');
	};
	const kinds = [
		words, words, list, list, list,
		() => `${words()}\n${words()}${rng.pick(['', '\\', '  '])}\n${words()}`,
		() => rng.pick([`## ${words()} ##`, 'Title\n===', 'Title\n---', '---', '***', '![pic](a.png)', '    code\n\n      more', '~~~js\nlet a\n\n  b\n~~~']),
		() => rng.pick([`> ${words()}\n> \n> * ${words()}`, `> [!NOTE]\n> ${words()}`, `<details>\n<summary>${words()}</summary>\n\n* one\n\n</details>`, '| a | b |\n|---|:-:|\n| *y* | 2 |', '<div>\n  <b>x</b>\n</div>']),
		() => rng.pick(['[ref]: https://a.com', '[ref]: https://b.com "T"', `[^1]: ${words()}`, `[^note]: ${words()}\n\n    more of it`]),
	];
	let out = rng.chance(0.2) ? '---\ntitle: A\n---\n\n' : '';
	for (let i = rng.int(11); i >= 0; i--) out += rng.pick(kinds)() + (i ? rng.pick(['\n\n', '\n\n', '\n\n\n', '\n  \n']) : rng.pick(['\n', '', '\n\n']));
	return out.replace(/\n/g, rng.pick(['\n', '\n', '\r\n', '\r']));
}

/** A block as Markdown can say it: no id, and no blank lines (kept as they were, where the writer would tidy them). */
const said = (node: Node) => JSON.stringify(node.toJSON(), (key, value) => (key === 'id' || key === 'gap' ? undefined : value));
/** A page's blocks, its notes last. (Notes that refer to each other can be read in more than one order.) */
const inOrder = (doc: Node) => {
	const [notes, text] = [doc.children.filter(isNote).map(said), doc.children.filter((node) => !isNote(node)).map(said)];
	return [...text, ...notes.sort()];
};
const setup = (seed: number) => {
	const rng = new Rng(seed);
	const file = randomFile(rng);
	const options: ReadOptions = rng.chance(0.3) ? { lineBreaks: 'paragraph' } : {};
	return { rng, file, options, open: openMarkdown(file, schema, options), read: (text: string) => readNode(schema, fromMarkdown(text, schema, options)).doc };
};

it('typing in one block of any file leaves every other line of it as it was', () => {
	let typings = 0;
	for (let seed = 1; seed <= 200; seed++) {
		const { file, open } = setup(seed);
		const lines = file.split(/\r\n?|\n/);
		open.doc.forEach((block, pos) => {
			// An address edited is every link's to it.
			if (!block.isTextblock || !block.childCount || /^\[|^---/.test(block.textContent)) return;
			const out = open.write(EditorState.create({ doc: open.doc }).tr.insertText('z', pos + 1 + block.content.size).doc).split(/\r\n?|\n/);
			let above = 0;
			while (above < lines.length && lines[above] === out[above]) above++;
			let below = 0;
			while (below < Math.min(lines.length, out.length) - above && lines.at(-1 - below) === out.at(-1 - below)) below++;
			const own = block.textContent.split('\n');
			const changed = lines.slice(above, lines.length - below).filter((l) => l.trim());
			// A block's own lines: its text's, a heading's or a fence's, and a row's or a note's further ones.
			const most = own.length + block.content.content.filter((n) => n.type.name === 'hard_break').length + 2;
			expect(changed.length, `seed ${seed}: ${block.textContent}`).toBeLessThanOrEqual(most);
			typings++;
		});
	}
	expect(typings).toBeGreaterThan(700);
}, 30_000);

it('reads as the whole page written anew, after any edits, undone or not', () => {
	const warn = vi.spyOn(console, 'warn');
	for (let seed = 1; seed <= 100; seed++) {
		const { rng, file, options, open, read } = setup(seed);
		expect(said(open.doc), `seed ${seed}`).toBe(said(read(file)));
		const pages = [open.doc];
		for (let step = 0; step < 8; step++) {
			let doc = rng.pick(pages);
			if (rng.chance(0.8)) {
				const tr = randomEdit(rng, EditorState.create({ doc }));
				if (!tr?.doc.childCount) continue;
				doc = withIds(normalizeDoc(tr.doc));
				pages.push(doc);
			}
			const out = open.write(rng.chance(0.1) ? schema.nodeFromJSON(doc.toJSON()) : doc);
			if (doc === open.doc) expect(out, `seed ${seed}, step ${step}: everything undone`).toBe(file);
			// Or as the page itself, where the whole page's writer doesn't manage that.
			const [now, whole, page] = [read(out), read(writeMarkdown(doc, options)), doc].map(inOrder);
			expect(now.length, `seed ${seed}, step ${step}`).toBe(whole.length);
			now.forEach((block, k) => expect([whole[k], page[k]], `seed ${seed}, step ${step}, block ${k}`).toContain(block));
		}
	}
	expect(warn).not.toHaveBeenCalled();
}, 30_000);
