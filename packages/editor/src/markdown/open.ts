/**
 * A Markdown file open in an editor: read once, and written back with the text of every block that
 * didn't change as it was in the file, whatever its style (`*` bullets, a title over `===`, three
 * blank lines). Only a changed block is written the editor's way (write.ts), and only the lines
 * round it are read again, so a save costs what changed and not the whole page.
 *
 * Each block keeps its lines and what stood before them (Item). A write lines the page's blocks up
 * with those, puts new text in for the changed ones, and reads the file again from the nearest
 * unchanged block above that isn't indented to the nearest one below: what's read there must be
 * the page's blocks, or what the whole page's writer would give for them. Where it isn't (a
 * paragraph now right under another, a row that now begins its list), the blocks there are written
 * the editor's way, a few more at each try (`settleParts`), and in the end the whole file is.
 */
import type { Node, Schema } from 'prosemirror-model';
import { depthOf } from '../model/depth';
import { pairBlocks } from '../model/pairs';
import { readNode } from '../model/read';
import { sameBlock } from '../model/same';
import { footnotesLast, isNote, notesInOrder } from './nodes/footnote';
import { definitionsOf, fromMarkdown, indentOf, readPart, splitLines, type Piece, type ReadOptions } from './read';
import { isSettledInPart, rulesOf } from './rules';
import { definitionsIn, frontMatterLines, verbatimParagraph, type Definition } from './verbatim';
import { indented, markdownFormat, pageWriter, writeMarkdownCached } from './write';

/** One block and its place in the file. A block written again is a new one. */
type Item = {
	readonly node: Node;
	/** Its lines as they stand in the file, indent and all; null for a block Markdown doesn't write (an empty paragraph). */
	readonly text: string | null;
	/** What stands between the block written before it and its first line. */
	readonly sep: string;
	/** New lines in `sep` and in `text`. */
	readonly skip: number;
	readonly breaks: number;
	readonly indent: number;
	/** What its text reads as, where that isn't `node` (an attribute Markdown doesn't have was set). */
	readonly read?: Node;
	/** Put together here, not read from the file. */
	readonly made?: boolean;
	/** The labels its text could be references to. */
	labels: ReadonlySet<string> | null;
	/** Its text doesn't read as this block, but the whole page's writer had no better: a reference it might make may have its address back since. */
	inexact?: boolean;
	/** Its lines alone don't read as this block: no part of the file starts or ends here. */
	joined?: boolean;
	/** It begins something a later line could end (`isOpen`), once looked for. */
	open?: boolean;
};

type File = {
	/** The page last read or written, and its file. */
	doc: Node;
	text: string;
	/** The file's front matter, and how its last line ends. */
	front: { node: Node; text: string; end: string } | null;
	/** The blocks after it, in the file's order. */
	items: Item[];
	/** What stands after the last one. */
	tail: string;
	/** The lines `items` and `tail` make. */
	lines: string[];
	refs: Map<string, Definition>;
	/** The items are in the page's order: they aren't when the file has footnotes among its text. */
	inOrder: boolean;
};

/** What a block was in the file (or before this write), the block above it, and whether the file had front matter. */
type Past = { item: Item; above: Item | null; front: boolean };

/** A Markdown file open in an editor (`openMarkdown`). */
export type OpenMarkdown = {
	/** The page, with the ids an editor would give its blocks: `PageEditor` takes it as it is. */
	doc: Node;
	/** The page as the file's text again, with every block that didn't change as it was; null for an empty page, as `onchange` has it. */
	write(doc: Node | null): string;
};

/** How new lines end in this file: `markdownFormat`'s way, but for a file that has only `\r`. */
const lineEndOf = (text: string) => (text.includes('\r') && !text.includes('\n') ? '\r' : markdownFormat(text).lineEnding);

/** The new lines in `text`, as the reader counts them. */
const breaksIn = (text: string) => splitLines('\n' + text).length - 2;

const idOf = (node: Node): string | null => (typeof node.attrs.id === 'string' && node.attrs.id ? node.attrs.id : null);

/** The same block, unchanged. */
const isSame = (a: Node, b: Node) => a === b || (idOf(a) === idOf(b) && sameBlock(a, b));

/** `list` with `by` in for `count` of its things from `at`. */
const spliced = <T>(list: readonly T[], at: number, count: number, by: readonly T[]): T[] => list.slice(0, at).concat(by, list.slice(at + count));

/** `sameBlock`, quick for a block that was only given an id: it shares its content. */
const isAsRead = (now: Node, read: Node) =>
	now === read || (now.type === read.type && now.content === read.content && Object.keys(now.attrs).every((k) => k === 'id' || now.attrs[k] === read.attrs[k])) || sameBlock(now, read);

const unwritten = (node: Node): Item => ({ node, text: null, sep: '', skip: 0, breaks: 0, indent: 0, labels: null });

/** A file as its blocks and their text; null when they can't be told apart (a rule of the app's that makes several blocks of one, or settles or rearranges the page its own way). */
function readFile(text: string, schema: Schema, options: ReadOptions): File | null {
	const rules = rulesOf(schema);
	if (!isSettledInPart(rules) || rules.prepare.some((prepare) => prepare !== footnotesLast)) return null;
	const eol = lineEndOf(text);
	const last = eol.repeat(markdownFormat(text).finalNewlines);
	const all = splitLines(text);
	const bom = text.startsWith('\uFEFF') ? 1 : 0;
	/** Where each line starts. */
	const starts = [bom];
	for (const end of text.slice(bom).matchAll(/\r\n?|\n/g)) starts.push(bom + end.index + end[0].length);
	const endOf = (line: number) => starts[line] + all[line].length;

	const frontLines = frontMatterLines(all);
	const matter = frontLines ? verbatimParagraph(schema, all.slice(0, frontLines)) : null;
	const first = matter ? frontLines : 0;
	const lines = first < all.length ? all.slice(first) : [''];
	const refs = definitionsOf(lines);
	const { pieces } = readPart(lines, schema, options, refs, 0, lines.length, !!matter);
	if (pieces.some((p) => p.nodes.length > 1) || (matter && pieces.length && !pieces[0].nodes.length)) return null;
	const kept = pieces.filter((p) => p.nodes.length);
	const blocks = rules.settle.reduce(
		(nodes, settle) => settle(nodes),
		kept.map((p) => p.nodes[0]),
	);
	const inFile = matter ? [matter, ...blocks] : blocks.length ? blocks : [schema.nodes.paragraph.create()];
	const page = rules.prepare.reduce((doc, prepare) => prepare(doc), schema.topNodeType.create(null, inFile));
	const { doc } = readNode(schema, page);
	if (doc.childCount !== inFile.length) return null;
	const front = matter && { node: matter, text: text.slice(bom, endOf(frontLines - 1)), end: text.slice(endOf(frontLines - 1), starts[frontLines]) || eol };
	// The two would be one line's end with the first line a save puts after it.
	if (front?.end === '\r' && eol !== '\r') return null;
	const inOrder = page.children.every((node, k) => node === inFile[k]);
	const places = inOrder ? null : new Map(page.children.map((node, k) => [node, k]));
	const nodeAt = (k: number) => doc.child(places ? places.get(inFile[k])! : k);

	const items: Item[] = [];
	let done = first < all.length ? starts[first] : text.length;
	kept.forEach((piece, k) => {
		const from = first + piece.from;
		const node = nodeAt(k + (matter ? 1 : 0));
		const own = text.slice(starts[from], endOf(first + piece.to - 1));
		const sep = text.slice(done, starts[from]);
		done = starts[from] + own.length;
		const item: Item = { node, text: own, sep, skip: piece.from - (k ? kept[k - 1].to - 1 : 0), breaks: piece.to - 1 - piece.from, indent: indentOf(all[from]), labels: piece.labels };
		// One the normalizer put at another depth reads so only where it stands: it isn't kept as what the text says.
		items.push(depthOf(node) !== depthOf(blocks[k]) || isAsRead(node, blocks[k]) ? item : { ...item, read: blocks[k] });
	});
	if (!kept.length && !matter) items.push(unwritten(doc.child(0)));
	return {
		doc,
		text,
		front: front && { ...front, node: nodeAt(0) },
		items,
		tail: kept.length ? text.slice(done) : last,
		lines: kept.length ? lines : splitLines(last),
		refs,
		inOrder,
	};
}

/**
 * The file with its blocks under the ids `page` has for them, where more of them say the same under
 * another id than have their own: an editor that took a new version of the page in (the file changed
 * on disk) keeps the ids it had for the blocks it could match, by the same measure (`pairBlocks`).
 */
function asNamedIn(page: Node, file: File): File {
	const ids = new Set(page.children.map(idOf));
	const known = file.doc.children.filter((node) => ids.has(idOf(node))).length;
	if (known * 2 > page.childCount) return file;
	const named = new Map<Node, Node>();
	let same = 0;
	pairBlocks(file.doc, page, true).forEach((j, i) => {
		const [node, now] = [file.doc.child(i), page.maybeChild(j)];
		if (!now || idOf(now) === idOf(node)) return;
		if (sameBlock(node, now)) same++;
		named.set(node, sameBlock(node, now) ? now : node.type.create({ ...node.attrs, id: now.attrs.id }, node.content, node.marks));
	});
	if (same <= known) return file;
	const as = (node: Node) => named.get(node) ?? node;
	return {
		...file,
		doc: file.doc.type.create(file.doc.attrs, file.doc.children.map(as)),
		front: file.front && { ...file.front, node: as(file.front.node) },
		items: file.items.map((item) => ({ ...item, node: as(item.node) })),
	};
}

/** A line that can end something begun far above it. */
const ENDS = /-->|<\/(?:pre|script|style|textarea|details)|\$\$|:::|`{3}|~{3}/i;

/** Something begins in this block that nothing in it ends: a line further down could, and would make them one block. */
function isOpen(item: Item): boolean {
	return (item.open ??= !!item.text && /[<$:`~]/.test(item.text) && opens(item.text));
}

function opens(text: string): boolean {
	const count = (of: RegExp) => text.match(of)?.length ?? 0;
	if (count(/\$\$/g) % 2 || count(/^\s*(?:`{3}|~{3})/gm) % 2 || count(/^\s*:{3,}[ \t]*\S/gm) > count(/^\s*:{3,}[ \t]*$/gm)) return true;
	return [
		[/^\s*<!--/gm, /-->/],
		[/^\s*<(?:pre|script|style|textarea)(?=[\s>]|$)/gim, /<\/(?:pre|script|style|textarea)>/i],
		[/^\s*<details(?=[\s>])/gim, /<\/details>/i],
	].some(([begins, ends]) => {
		const last = [...text.matchAll(begins)].at(-1);
		return !!last && !ends.test(text.slice(last.index));
	});
}

/** The lines that differ, with the one below them: how it reads can hang on the line above it. */
function differing({ old, now }: { old: string[]; now: string[] }): { old: string[]; now: string[] } {
	let from = 0;
	while (from < old.length && from < now.length && old[from] === now[from]) from++;
	let back = 0;
	while (back < old.length - from && back < now.length - from && old[old.length - 1 - back] === now[now.length - 1 - back]) back++;
	back = Math.max(0, back - 1);
	return { old: old.slice(from, old.length - back), now: now.slice(from, now.length - back) };
}

/** A line that gives a reference its address, or one that starts or ends code, where such a line is text. */
const DEFINES = /^\s*(?:\[(?!\^)|`{3}|~{3})/;

/** The labels whose address isn't the same in the two. */
function changedLabels(a: Map<string, Definition>, b: Map<string, Definition>): string[] {
	return [...new Set([...a.keys(), ...b.keys()])].filter((key) => a.get(key)?.href !== b.get(key)?.href || a.get(key)?.title !== b.get(key)?.title);
}

/** A list row's marker and the spaces after it. */
const MARKER = /^[ \t]*(([-*+]|\d{1,9}[.)]) {1,4})(?=\S)/;

/** A row's Markdown with the bullet (`*`, `+`) or the `)` of `like`, a row of its list; or, with `own`, the row itself as it was, with its whole number. */
function markedAs(md: string, like: string | null | undefined, own: boolean): string {
	const mark = MARKER.exec(like ?? '')?.[2];
	if (!mark) return md;
	return /\d/.test(mark) ? md.replace(/^(\d+)\. /, own ? `${mark} ` : `$1${mark.at(-1)} `) : md.replace(/^- /, `${mark} `);
}

/** What was read says what the page's block does; one the page never read has no blank lines of its own to keep (`gap`). */
const readsAs = (read: Node, node: Node) => sameBlock(read, node) || (node.attrs.gap === null && typeof read.attrs.gap === 'number' && sameBlock(read.type.create({ ...read.attrs, gap: null }, read.content, read.marks), node));

const isAlikeKind = (a: Node, b: Node) => a.type === b.type && a.attrs.kind === b.attrs.kind;

/**
 * Opens a Markdown file for an editor. `doc` is `fromMarkdown(text, schema, options)` with block
 * ids; `write(page)` gives the file back. A block that didn't change keeps its own text, byte for
 * byte; a changed one is written as `writeMarkdown` writes it; undoing a change brings the file's
 * text back. Reading the file again gives the page that reading `writeMarkdown`'s would. A block
 * that didn't change is written again only where its text would no longer say the same: a numbered
 * row that now begins its list, a link by reference whose address was edited, a block whose indent
 * would now nest it somewhere else.
 *
 * Give `write` each page as the editor saves it; with `output="node"` a block that didn't change is
 * the same object and isn't even looked at. A block rule of the app's own (`markdown.blocks`) may
 * look past its block only for the line that ends it.
 */
export function openMarkdown(text: string, schema: Schema, options: ReadOptions = {}): OpenMarkdown {
	const format = markdownFormat(text);
	const empty = () => schema.topNodeType.createAndFill()!;
	const whole = (doc: Node) => writeMarkdownCached(doc, { lineBreaks: options.lineBreaks, format });
	const eol = lineEndOf(text);
	const read = readFile(text, schema, options);
	if (!read) {
		const { doc: page } = readNode(schema, fromMarkdown(text, schema, options));
		return { doc: page, write: (doc) => (doc === page ? text : whole(doc ?? empty())) };
	}
	let file = read;
	/** The file as opened, under the ids the pages come with. */
	let opened: File | null = null;
	const firsts = new Map<string, Past>();
	const cache = new WeakMap<Node, string>();
	return {
		doc: file.doc,
		write(given) {
			const doc = given ?? empty();
			if (doc === file.doc) return file.text;
			// Everything undone.
			for (const was of [read, opened]) if (was && doc.childCount === was.doc.childCount && doc.children.every((node, k) => isSame(was.doc.child(k), node))) return (file = { ...was, doc }).text;
			let next: File | null = null;
			try {
				const page = doc.type.schema === schema ? doc : schema.nodeFromJSON(doc.toJSON());
				if (!opened) file = opened = asNamedIn(page, read);
				const write = (order: number[] | null) => new Change(file, page, options, eol, firsts, cache, order).done();
				const order = arranged(file, page);
				// Notes left where the file has them can be in the way (between two rows of a list): then they go last.
				next = write(order) ?? (order && write(null));
			} catch (e) {
				// A save must go through: the whole file is written.
				console.warn('[editor] a Markdown file could not be written in part:', e);
			}
			if (!next) return whole(doc);
			file = { ...next, doc };
			return file.text;
		},
	};
}

/** The page's front matter as the file is to have it, or null. */
function frontOf(file: File, page: Node, written: () => string, eol: string): File['front'] {
	const node = page.firstChild;
	if (!node) return null;
	if (file.front && (file.front.node === node || sameBlock(file.front.node, node))) return file.front;
	if (node.type.name !== 'paragraph' || !node.textContent.startsWith('---')) return null;
	const text = written();
	const lines = splitLines(text);
	return frontMatterLines(lines) === lines.length ? { node, text, end: file.front?.end ?? eol } : null;
}

/**
 * The page's blocks in the order the file is to have them, as their places in it once its notes are
 * last (`footnotesLast`): a note stays under the block the file has it under. Null for that order.
 */
function arranged(file: File, page: Node): number[] | null {
	if (file.inOrder) return null;
	const { children } = footnotesLast(page);
	const places = new Map<unknown, number>();
	children.forEach((node, k) => places.set(node, k).set(idOf(node) ?? node, k));
	const under = new Map<number, number[]>();
	const placed = new Set<number>();
	let last = -1;
	for (const { node } of [...(file.front ? [file.front] : []), ...file.items]) {
		const k = places.get(node) ?? places.get(idOf(node));
		if (k === undefined || placed.has(k)) continue;
		if (!isNote(children[k])) last = k;
		else under.set(last, [...(under.get(last) ?? []), k]);
		placed.add(k);
	}
	// The ones that end the file stay its end.
	const ending = under.get(last) ?? [];
	under.delete(last);
	const order = [...(under.get(-1) ?? [])];
	children.forEach((node, k) => {
		if (!isNote(node)) order.push(k, ...(under.get(k) ?? []));
	});
	children.forEach((node, k) => {
		if (isNote(node) && !placed.has(k)) ending.push(k);
	});
	order.push(...ending);
	// Read back, the notes must come in the page's order (as it is, or as it would be written: notes that refer to notes can be in two).
	const read = notesInOrder(order.map((k) => children[k]));
	return [page.children, children].some((blocks) => blocks.filter(isNote).every((node, k) => node === read[k])) ? order : null;
}

/** What of a block is written the editor's way again: the lines before it where they join it to another, its text too, or both and just one blank line. */
type Anew = 'sep' | 'text' | 'all';

/** One write: the file being put together from the last one and the page's changes. */
class Change {
	private items: Item[];
	private lines: string[];
	private refs: Map<string, Definition>;
	/** The first item changed, and how many at the end aren't. */
	private from: number;
	private after: number;
	/** Items to read again: their text, or the block above them, isn't what it was. */
	private dirty = new Set<Item>();
	/** What an item put together here was before. */
	private was = new Map<Item, Item>();
	/** A changed line may give a reference its address, or hide one that does. */
	private defines = false;
	/** The written blocks the next one could be nested under, outermost first. */
	private stack: { item: Item; place: number }[] = [];

	private ready: Node;
	private writer: ReturnType<typeof pageWriter>;
	private rules;
	private front: File['front'];
	private body: readonly Node[];

	/** `firsts`: what each changed block was in the file as it was opened, for an undo to bring back. */
	constructor(
		private file: File,
		private doc: Node,
		private options: ReadOptions,
		private eol: string,
		private firsts: Map<string, Past>,
		cache: WeakMap<Node, string>,
		/** The page's blocks as the file has them (`arranged`). */
		private order: number[] | null,
	) {
		this.rules = rulesOf(doc.type.schema);
		this.ready = this.rules.prepare.reduce((d, prepare) => prepare(d), doc);
		this.writer = pageWriter(this.ready, { lineBreaks: options.lineBreaks, cache });
		this.front = order && order[0] !== 0 ? null : frontOf(file, this.ready, () => this.inFile(this.writer.text(0)), eol);
		const inFile = order ? order.map((k) => this.ready.child(k)) : this.ready.children;
		this.body = this.front ? inFile.slice(1) : inFile;
		this.items = file.items;
		this.lines = file.lines;
		this.refs = file.refs;
		this.from = this.after = file.items.length;
	}

	/** The file with the page's changes; null when only the whole of it written anew says what the page does. */
	done(): File | null {
		const { doc, file, front } = this;
		const changes = this.putChanges();
		if (!changes) return { ...file, doc, front };
		const lines = differing(changes);
		// A line that could end what a block further up begins: everything is read again.
		const all = ENDS.test(lines.now.join('\n')) && this.items.slice(0, this.items.length - this.after).some((item) => !this.dirty.has(item) && isOpen(item));
		const defines = (this.defines = [...lines.old, ...lines.now].some((line) => DEFINES.test(line)));
		for (let round = 0; ; round++) {
			if (this.defines) this.readRefs(!round);
			if (!this.dirty.size) break;
			if (round > 3 || !(all && !round ? this.settle(0, this.items.length - 1) !== null : this.settleParts())) return null;
			this.dirty.clear();
		}
		if ((!this.front && frontMatterLines(this.lines)) || (defines && this.isRefLost())) return null;
		return { doc, text: this.text(), front, items: this.items, tail: file.tail, lines: this.lines, refs: this.refs, inOrder: !this.order };
	}

	private inFile = (md: string) => md.replace(/\r\n?|\n/g, this.eol);

	/** The place in the page of the block at `i` in the file. */
	private placeOf(i: number): number {
		const k = this.front ? i + 1 : i;
		return this.order ? this.order[k] : k;
	}

	/** The last line of the items up to `i` (0 with none). */
	private lineOf(i: number): number {
		let line = 0;
		for (let k = 0; k <= i; k++) line += this.items[k].skip + this.items[k].breaks;
		return line;
	}

	/** The nearest written item at or above `i` (at or below it when `step` is 1), or -1. */
	private written(i: number, step = -1): number {
		while (i >= 0 && i < this.items.length && this.items[i].text === null) i += step;
		return i < this.items.length ? i : -1;
	}

	private writtenAbove(i: number): Item | null {
		const at = this.written(i - 1);
		return at < 0 ? null : this.items[at];
	}

	/** Puts `by` in for the items from `a` to `b`. Returns the lines there, before and after, with the line below them. */
	private put(a: number, b: number, by: Item[]): { old: string[]; now: string[] } {
		const line = this.lineOf(a - 1);
		let count = 1;
		for (let i = a; i < b; i++) count += this.items[i].skip + this.items[i].breaks;
		const now = splitLines('\n' + by.map((item) => (item.text === null ? '' : item.sep + item.text)).join('')).slice(1);
		if (this.writtenAbove(a)) now[0] = this.lines[line] + now[0];
		const old = this.lines.slice(line, line + count);
		this.lines = spliced(this.lines, line, count, now);
		this.from = Math.min(this.from, a);
		this.after = Math.min(this.after, this.items.length - b);
		this.items = spliced(this.items, a, b - a, by);
		const below = this.lines.slice(line + now.length, line + now.length + 1);
		return { old: [...old, ...below], now: [...now, ...below] };
	}

	/** Puts the page's blocks in for the file's, between what's the same at either end; null when all of it is. */
	private putChanges() {
		const { items: old, body, file } = this;
		const most = Math.min(old.length, body.length);
		let a = 0;
		if (!!this.front === !!file.front) while (a < most && isSame(old[a].node, body[a])) a++;
		if (a === old.length && a === body.length && this.front === file.front) return null;
		let back = 0;
		while (back < most - a && isSame(old[old.length - 1 - back].node, body[body.length - 1 - back])) back++;
		// The first block below the changed ones has another above it.
		while (back && old[old.length - back].text === null) back--;
		if (back) back--;
		// Ones beside them that had to be written again to stand where they did may have their text back.
		while (a && this.standIn(old[a - 1])) a--;
		while (back && this.standIn(old[old.length - back])) back--;
		const b = old.length - back;
		const end = body.length - back;

		const places = new Map<unknown, number>();
		for (let i = a; i < b; i++) places.set(old[i].node, i).set(idOf(old[i].node) ?? old[i].node, i);
		const by: Item[] = [];
		this.stackAbove(a);
		let above = this.writtenAbove(a);
		for (let i = a; i < end; i++) {
			const node = body[i];
			const id = idOf(node);
			// Blocks with no ids are told apart by their place, where there are as many as before.
			const at = places.get(node) ?? places.get(id) ?? (id === null && b === end ? i : undefined);
			const last = at === undefined ? undefined : { item: old[at], above: this.writtenAbove(at), front: !!file.front };
			const first = id === null ? undefined : this.firsts.get(id);
			const item = this.make(i, above, [first, last].filter((past) => !!past));
			by.push(item);
			if (last && item !== last.item) this.was.set(item, last.item);
			if (item.text === null) continue;
			if (item !== last?.item || above !== last.above) {
				this.dirty.add(item);
				// Kept with the block that was above it, for when that comes back.
				if (at !== undefined) this.keepFirst(old[at], at);
			}
			this.push(item, i);
			above = item;
		}
		// The last block may be gone: the one above it now ends the file.
		if (!back && above) this.dirty.add(above);
		const still = new Set(by);
		for (let i = a; i < b; i++) if (!still.has(old[i])) this.keepFirst(old[i], i);
		return this.put(a, b, by);
	}

	/** Keeps what a block of the file was, once. */
	private keepFirst(item: Item, i: number) {
		const id = idOf(item.node);
		if (id !== null && !item.made && item.text !== null && !this.firsts.has(id)) this.firsts.set(id, { item, above: this.writtenAbove(i), front: !!this.file.front });
	}

	private push(item: Item, i: number) {
		this.stack.length = Math.min(this.stack.length, depthOf(item.node));
		this.stack.push({ item, place: this.placeOf(i) });
	}

	/** The stack as it is before the item at `i`. */
	private stackAbove(i: number) {
		// The front matter is a block of the page: ones at its start can be nested under it.
		this.stack = this.front ? [{ item: { ...unwritten(this.front.node), text: this.front.text }, place: 0 }] : [];
		const above: number[] = [];
		for (let k = this.written(i - 1); k >= 0; k = this.written(k - 1)) {
			above.push(k);
			if (!depthOf(this.items[k].node)) break;
		}
		for (const k of above.reverse()) this.push(this.items[k], k);
	}

	/** True for the same block, changed or not. */
	private isStill(now: Item | null, then: Item | null): boolean {
		return now === then || (!!now && !!then && (this.was.get(now) === then || (idOf(now.node) !== null && idOf(now.node) === idOf(then.node))));
	}

	/** What goes between `above` and the block at `i`: what did, where that's still right, else (or `anew`) what the writer puts there. */
	private sepOf(i: number, above: Item | null, past: Past[], anew?: Anew): string {
		const node = this.body[i];
		if (!anew) {
			const kept = past.find((p) => p.item.text !== null && isAlikeKind(p.item.node, node) && this.isStill(above, p.above) && (above ? isAlikeKind(above.node, p.above!.node) : !!this.front === p.front));
			if (kept) return kept.item.sep;
		}
		const place = this.placeOf(i);
		if (!above) return this.front ? this.eol.repeat(this.writer.blankLines(this.front.node, place)) : '';
		const before = this.ready.maybeChild(place - 1);
		const blanks = this.order && !(before && isSame(before, above.node)) ? 1 : this.writer.blankLines(above.node, place);
		// More blank lines than one stay, but where they count (`gap`).
		const apart = anew === 'all' || !blanks ? undefined : past.find((p) => p.above && p.item.skip > 1 && (this.options.lineBreaks !== 'paragraph' || p.item.skip === blanks + 1));
		return apart ? apart.item.sep : this.eol.repeat(1 + blanks);
	}

	/** The block at `i` as an item under `above`. `past`: what it was, in the file as opened and in the last one. */
	private make(i: number, above: Item | null, past: Past[], anew?: Anew): Item {
		const { stack, writer } = this;
		const node = this.body[i];
		const place = this.placeOf(i);
		let md: string | undefined;
		const written = () => (md ??= writer.text(place));
		const isAsDeep = (item: Item) => item.text !== null && depthOf(item.node) === depthOf(node);
		// Its text in the file, when it says the same or nothing Markdown can say changed (a toggle was opened).
		const from = anew && anew !== 'sep' ? undefined : past.find(({ item }) => sameBlock(item.node, node) || (isAsDeep(item) && writer.alike(item.node, place, written())))?.item;
		if (from ? from.text === null : !written()) return from?.node === node ? from : unwritten(node);
		const sep = this.sepOf(i, above, past, anew);
		if (from) {
			if (from.node === node && from.sep === sep) return from;
			const read = from.read ?? (sameBlock(from.node, node) ? undefined : from.node);
			return { node, text: from.text, sep, skip: breaksIn(sep), breaks: from.breaks, indent: from.indent, labels: from.labels, made: true, ...(read && { read }) };
		}
		const depth = Math.min(depthOf(node), stack.length);
		const beside = stack[depth]?.item;
		// As it stood in the file when it's back under the block it was under there, else as it does now.
		const near = (past.find((p) => isAsDeep(p.item) && this.isStill(above, p.above)) ?? past.findLast((p) => isAsDeep(p.item)))?.item;
		let indent = 0;
		if (near && !anew) indent = near.indent;
		else if (beside && (depth || beside.node.type === node.type)) indent = beside.indent;
		else if (depth) {
			const { item, place } = stack[depth - 1];
			indent = item.indent + (MARKER.exec(item.text!)?.[1].length ?? writer.column(place));
		}
		const isStillRow = !!near && isAlikeKind(near.node, node);
		const text = this.inFile(indented(markedAs(written(), isStillRow ? near.text : beside?.text, isStillRow && !anew), indent));
		return { node, text, sep, skip: breaksIn(sep), breaks: breaksIn(text), indent, labels: null, made: true };
	}

	/** The addresses of the references as the file is now; a block that refers to one that changed is read again. `first`: before anything was settled. */
	private readRefs(first: boolean) {
		const now = definitionsOf(this.lines);
		const labels = changedLabels(this.refs, now);
		// An inexact one may have been written by an address the page has and the file hides.
		if (first || labels.length) for (const item of this.items) if (item.inexact || (item.labels && labels.some((label) => item.labels!.has(label)))) this.dirty.add(item);
		this.refs = now;
		this.defines = false;
		// One written again for an address that has changed since may have its text in the file back.
		for (let i = 0; labels.length && i < this.items.length; i++) {
			const first = this.standIn(this.items[i]);
			if (first?.labels && labels.some((label) => first.labels!.has(label))) this.bringBack(i);
		}
	}

	/** What a block written again only for what's round it was in the file; null for any other. */
	private standIn(item: Item): Item | null {
		const first = item.made && item.text !== null ? this.firsts.get(idOf(item.node) ?? '')?.item : undefined;
		return first && sameBlock(first.node, item.node) ? first : null;
	}

	/** Puts the text a block had in the file back, and what stood before the next one. */
	private bringBack(i: number) {
		const next = this.written(i + 1, 1);
		const until = next < 0 ? i : next;
		this.stackAbove(i);
		let above = this.writtenAbove(i);
		const by: Item[] = [];
		for (let k = i; k <= until; k++) {
			const now = this.items[k];
			const first = this.firsts.get(idOf(now.node) ?? '');
			const item = first && now.text !== null ? this.make(k, above, [first, { item: now, above: this.writtenAbove(k), front: !!this.front }]) : now;
			by.push(item);
			if (item.text === null) continue;
			this.dirty.add(item);
			this.push(item, k);
			above = item;
		}
		const { old, now } = this.put(i, until + 1, by);
		this.defines ||= [...old, ...now].some((line) => DEFINES.test(line));
	}

	/** A block's reference has its address in the page, and would in the whole page's file, but not in this one (under a row's indent, say, it's text). */
	private isRefLost(): boolean {
		const hidden = changedLabels(definitionsIn(this.ready), this.refs);
		if (!hidden.length || !this.items.some((item) => item.inexact && hidden.some((label) => item.labels?.has(label)))) return false;
		return changedLabels(definitionsOf(splitLines(this.writer.blocks(this.ready.children.map((_, k) => k)))), this.refs).length > 0;
	}

	/** A part of the file can be read from this item on, or up to its end: it isn't indented and didn't change. */
	private isEdge(i: number): boolean {
		const item = this.items[i];
		return item.text !== null && !item.indent && !item.joined && !depthOf(item.node) && !this.dirty.has(item);
	}

	private edgeAbove(i: number): number {
		while (i > 0 && !this.isEdge(i)) i--;
		return Math.max(0, i);
	}

	private edgeBelow(i: number): number {
		const last = this.items.length - 1;
		for (; i < last; i++) {
			if (!this.isEdge(i)) continue;
			// The next one is read by what's above it, so a changed one is in this part too.
			const next = this.written(i + 1, 1);
			if (next < 0 || !this.dirty.has(this.items[next])) return i;
			i = next;
		}
		return last;
	}

	/** Reads the parts of the file round the changed blocks, and puts right what doesn't read as the page does. */
	private settleParts(): boolean {
		for (let i = 0; i < this.items.length; i++) {
			if (!this.dirty.has(this.items[i])) continue;
			const bottom = this.settle(this.edgeAbove(i - 1), this.edgeBelow(i + 1));
			if (bottom === null) return false;
			i = bottom;
		}
		return true;
	}

	/**
	 * Reads the file from `top` to `bottom`, and writes blocks there again until it reads as the page
	 * does: what's before the changed ones that read wrong first, then those themselves, from the top one at
	 * a time (the others may read right after that) and then together, with those beside them when
	 * that wasn't enough, then all of them, then ones further off. Returns where it ended, or null
	 * when none of that does.
	 */
	private settle(top: number, bottom: number): number | null {
		let wrong = this.wrongIn(top, bottom);
		const rewrite = (how: (i: number, item: Item) => Anew | undefined) => {
			this.rewrite(top, bottom, how);
			// The part ends at blocks that are as they were: ones written again may read otherwise beside the next.
			top = this.edgeAbove(top);
			bottom = this.edgeBelow(bottom);
			wrong = this.wrongIn(top, bottom);
		};
		if (wrong) {
			const [changed, near] = [new Set(this.dirty), new Set(wrong.flatMap((i) => [i, i + 1]))];
			rewrite((i, item) => (changed.has(item) && near.has(i) ? 'sep' : undefined));
		}
		const those = new Set<number>();
		for (let tries = 0; wrong && tries < 12; tries++) {
			const next: number[] = tries < 8 ? [wrong.find((i) => !those.has(i)) ?? wrong[0]] : wrong;
			for (const i of next) {
				if (those.has(i)) those.add(i - 1).add(i + 1);
				those.add(i);
			}
			rewrite((i) => (those.has(i) ? 'text' : undefined));
		}
		for (let tries = 0; wrong && tries < 4; tries++) {
			if (tries) (top = this.edgeAbove(top - 1)), (bottom = this.edgeBelow(Math.min(bottom + 1, this.items.length - 1)));
			rewrite((i) => (tries === 3 || (i > top && i < bottom) ? 'all' : undefined));
		}
		return wrong ? null : bottom;
	}

	/** Writes the items from `top` to `bottom` again, as `how` says for each. */
	private rewrite(top: number, bottom: number, how: (i: number, item: Item) => Anew | undefined) {
		this.stackAbove(top);
		const by: Item[] = [];
		let above = this.writtenAbove(top);
		for (let i = top; i <= bottom; i++) {
			const now = this.items[i];
			const anew = now.text === null ? undefined : how(i, now);
			const item = anew ? this.make(i, above, [{ item: now, above: this.writtenAbove(i), front: !!this.front }], anew) : now;
			by.push(item);
			if (item !== now) {
				this.dirty.add(item);
				this.was.set(item, this.was.get(now) ?? now);
				this.keepFirst(now, i);
			}
			if (item.text === null) continue;
			this.push(item, i);
			above = item;
		}
		const { old, now } = this.put(top, bottom + 1, by);
		this.defines ||= [...old, ...now].some((line) => DEFINES.test(line));
	}

	/** The items from `top` to `bottom` that the file doesn't read as the page has them; null when it reads right. */
	private wrongIn(top: number, bottom: number): number[] | null {
		const { items, lines, rules, options, refs } = this;
		const { schema } = this.doc.type;
		const at = this.written(top, 1);
		if (at < 0 || at > bottom) return null;
		const start = this.lineOf(at) - items[at].breaks;
		const above = this.writtenAbove(at);
		const from = start - items[at].skip + (above ? 1 : 0);
		const until = this.written(bottom + 1, 1) < 0 ? lines.length : this.lineOf(bottom) + 1;
		const under = !!above || !!this.front;
		const wanted: number[] = [];
		/** The first and last line of each. */
		const own: [first: number, last: number][] = [];
		for (let i = at, line = start - items[at].skip; i <= bottom; i++) {
			if (items[i].text === null) continue;
			const first = line + items[i].skip;
			wanted.push(i);
			own.push([first, (line = first + items[i].breaks)]);
		}

		// Numbered rows go on from the ones above.
		const before: Node[] = [];
		for (let i = this.written(at - 1); i >= 0; i = this.written(i - 1)) {
			before.unshift(items[i].node);
			if (!depthOf(items[i].node)) break;
		}
		const settled = (pieces: Piece[], before: Node[]) => rules.settle.reduce((nodes, settle) => settle(nodes), [...before, ...pieces.flatMap((p) => p.nodes)]).slice(before.length);

		const { pieces, end } = readPart(lines, schema, options, refs, from, until, under);
		const nodes = settled(pieces, before);
		const isRight = (k: number, item: Item) => readsAs(nodes[k], item.node) || (!!item.read && sameBlock(nodes[k], item.read));
		const read = pieces.filter((p) => p.nodes.length);
		const isPaired = end === until && nodes.length === wanted.length;
		// Read from other lines than its own, blank ones aside: code with no end takes the next one's first line for its end, and that one's last line begins another.
		const isApart = (a: number, b: number) => lines.slice(Math.min(a, b), Math.max(a, b)).some((line) => line.trim());
		const moved = isPaired ? wanted.filter((_, k) => isApart(read[k].from, own[k][0]) || isApart(read[k].to, own[k][1] + 1)) : [];
		if (moved.length) return moved;
		const unlike = isPaired ? wanted.flatMap((i, k) => (isRight(k, items[i]) ? [] : [k])) : [];
		if (!isPaired || unlike.length) {
			// What the whole page's writer would have the file say here is right too.
			const all = Array.from({ length: bottom - at + 1 }, (_, k) => this.placeOf(at + k)).sort((a, b) => a - b);
			const isTop = !above && !!this.front;
			const written = isTop ? this.writer.blocks([0, ...all]).slice(this.writer.text(0).length).replace(/^\n+/, '') : this.writer.blocks(all);
			const anew = [...lines.slice(above ? from - 1 : 0, start), ...splitLines('\n' + written).slice(1), ''];
			// Where the file has the blocks in another order, the rows above in the page's.
			const inPage: Node[] = [];
			for (let k = all[0] - 1; this.order && k >= (this.front ? 1 : 0) && !inPage.some((node) => !depthOf(node)); k--) inPage.unshift(this.ready.child(k));
			const theirs = settled(readPart(anew, schema, options, refs, above ? 1 : 0, anew.length, under).pieces, this.order ? inPage : before);
			if (isPaired) {
				/** The place of each in the page's order, which is the one `theirs` is in. */
				const rank = new Map([...wanted].sort((i, j) => this.placeOf(i) - this.placeOf(j)).map((i, k) => [i, k]));
				// (A nested note among the text would be nested under what's there, not under the page's last block.)
				const isAstray = (k: number) => !!this.order && isNote(nodes[k]) && depthOf(nodes[k]) !== depthOf(items[wanted[k]].node);
				const wrong = theirs.length === nodes.length ? unlike.filter((k) => isAstray(k) || !sameBlock(nodes[k], theirs[rank.get(wanted[k])!])) : unlike;
				if (wrong.length) return wrong.map((k) => wanted[k]);
			} else {
				// How many read right from either end: what's wrong is between them.
				const [n, w, t] = [nodes.length, wanted.length, this.order ? 0 : theirs.length];
				let top = 0;
				while (top < n && ((top < w && isRight(top, items[wanted[top]])) || (top < t && sameBlock(nodes[top], theirs[top])))) top++;
				let last = 0;
				if (end === until) while (last < n - top && ((last < w && isRight(n - 1 - last, items[wanted[w - 1 - last]])) || (last < t && sameBlock(nodes[n - 1 - last], theirs[t - 1 - last])))) last++;
				if (end !== until || n !== t || top + last < n) {
					const between = wanted.slice(top, Math.max(top, w - last));
					return between.length ? between : wanted.slice(Math.max(0, top - 1), top + 1);
				}
			}
		}
		const labels = isPaired ? null : new Set(read.flatMap((p) => [...(p.labels ?? [])]));
		wanted.forEach((i, k) => {
			items[i].labels = labels ?? read[k].labels;
			items[i].inexact = !isPaired || unlike.includes(k);
			if (labels && i > top && i < bottom) items[i].joined = true;
		});
		return null;
	}

	/** The file's text: the ends that didn't change as they are in the last one. */
	private text(): string {
		const { file, front, items } = this;
		const lead = (file.text.startsWith('\uFEFF') ? '\uFEFF' : '') + (front ? front.text : '');
		if (this.written(0, 1) < 0) return lead + (front ? file.tail : '');
		const sizeOf = (from: number, to: number) => {
			let size = 0;
			for (let i = from; i < to; i++) if (file.items[i].text !== null) size += file.items[i].sep.length + file.items[i].text!.length;
			return size;
		};
		const isKept = front === file.front && file.items.some((item) => item.text !== null);
		const from = isKept ? this.from : 0;
		const after = isKept ? this.after : 0;
		const middle = items.slice(from, items.length - after).map((item) => (item.text === null ? '' : item.sep + item.text));
		const start = lead + (front ? front.end : '');
		const count = file.items.length;
		return (from ? file.text.slice(0, start.length + sizeOf(0, from)) : start) + middle.join('') + (after ? file.text.slice(file.text.length - file.tail.length - sizeOf(count - after, count)) : file.tail);
	}
}
