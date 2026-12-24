/**
 * Reading saved JSON into a document without ever losing any of it, and writing it
 * back (`docJSON`).
 *
 * A node the schema can't read (a type it lacks: tables, toggles, callouts, footnotes in a schema without them;
 * a mark it lacks; an older `{ name }` mention) is kept whole as an "unsupported" node holding
 * its JSON: a block (`unsupported_block`) or, inside text, an inline (`unsupported_inline`). The
 * rest of the page opens and edits as usual; `docJSON` writes each kept node back exactly as it
 * was read, so saving never changes what this editor couldn't show. A known block whose content
 * doesn't fit (a code block holding a picture) is kept the same way.
 *
 * An attribute the schema lacks (on a block, a mark, the page) is kept beside the ones it has, on its
 * `unread` attribute, and written back where it was: the block edits as usual.
 *
 * Only when the schema has no unsupported nodes (a small preset without extensions/unsupported)
 * does a read drop anything; it then says `readOnly`, and the host must not save (PageEditor
 * opens such a page read-only with a notice).
 *
 * Then the document is normalized (normalize.ts) and given block ids (ids.ts), seeded from the
 * JSON so reading the same JSON twice gives the same document. The seed is only worked out when a
 * block needs an id: a page saved with its ids is never stringified whole.
 *
 * `readNode` takes a document already made (`fromMarkdown(text, schema)`) instead of its JSON: from
 * this schema it skips the JSON round trip and gives the same document `readDoc(node.toJSON())`
 * would, ids included. Pure: no DOM.
 */
import type { Node, Schema } from 'prosemirror-model';
import { Transform } from 'prosemirror-transform';
import { lazyIds, seededIds, withIds } from './ids';
import { flattens, isNameMention, mapped, migrateJSON, UNREAD, UNSUPPORTED_BLOCK, UNSUPPORTED_INLINE, type Json } from './migrate';
import { markNormal, normalizeTr } from './normalize';

export { UNSUPPORTED_BLOCK, UNSUPPORTED_INLINE } from './migrate';

export type ReadResult = {
	doc: Node;
	/** How many nodes were kept as unsupported. */
	kept: number;
	/** The attributes the schema doesn't have, kept and written back by `docJSON`: `callout.tone`, `link.rel`, one each. */
	unread: string[];
	/** Something couldn't be kept (no unsupported nodes in this schema): show it, but don't save it. */
	readOnly: boolean;
	/** Its top-level blocks are those it was read from, one for one, and none was given an id: a change can be said by their places (page-change.ts). */
	inPlace?: boolean;
};

const PARTS = new Set(['type', 'attrs', 'content', 'marks', 'text']);

/** A page nested deeper than this opens empty and read-only: walking it, or writing it back, would run out of stack. */
const MAX_DEPTH = 1000;
/** A block nested deeper than this is kept whole as unsupported: drawing it would run out of stack. */
const MAX_NESTED = 200;

/** Whether `json`'s content nests more than `max` deep, looking no deeper than that. */
function deeperThan(json: unknown, max: number): boolean {
	if (max < 0) return true;
	if (isJson(json) && Array.isArray(json.content)) for (const child of json.content) if (deeperThan(child, max - 1)) return true;
	return false;
}

const isJson = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A document from saved JSON: an empty page for none, and every node kept (above). */
export function readDoc(schema: Schema, json: unknown, makeId?: () => string): ReadResult {
	const empty = (): ReadResult => ({ doc: finish(schema.topNodeType.create(null, []), makeId ?? seededIds('')), kept: 0, unread: [], readOnly: false });
	if (!json) return empty();
	if (!isJson(json) || json.type !== schema.topNodeType.name || deeperThan(json, MAX_DEPTH)) return { ...empty(), readOnly: true };
	const reader = new Reader(schema);
	const migrated = reader.page(migrateJSON(json, schema));
	if (!migrated) return { ...empty(), readOnly: true };
	const blocks: Node[] = [];
	const deep = deeperThan(migrated, MAX_NESTED + 1);
	for (const child of migrated.content ?? []) {
		const node = reader.block(child, deep && deeperThan(child, MAX_NESTED));
		if (node) blocks.push(node);
	}
	let made: Node;
	let doc: Node;
	try {
		made = schema.topNodeType.create(migrated.attrs ?? null, blocks);
		doc = finish(made, makeId ?? lazyIds(() => JSON.stringify(json)));
		if (doc !== made || !isPlain(schema)) doc.check();
		// The blocks were each checked as they were read.
		else if (!schema.topNodeType.validContent(doc.content)) throw new RangeError('Blocks that can’t be in a page');
	} catch (e) {
		console.warn('[editor] a saved document could not be read; it opens read-only:', e);
		return { ...empty(), kept: reader.kept, unread: [...reader.unread], readOnly: true };
	}
	const inPlace = doc === made && !reader.lost && !(json.content ?? []).some((child) => flattens(child, schema));
	return { doc, kept: reader.kept, unread: [...reader.unread], readOnly: reader.lost, ...(inPlace && { inPlace }) };
}

/**
 * A document already made, read as `readDoc(schema, node.toJSON())` would read it, without the
 * round trip when it is of this schema: only normalized and given ids (seeded as its JSON would
 * seed them, and only if a block needs one). From another schema it goes through its JSON.
 */
export function readNode(schema: Schema, node: Node, makeId?: () => string): ReadResult {
	if (node.type !== schema.topNodeType) return readDoc(schema, node.toJSON(), makeId);
	try {
		const doc = finish(node, makeId ?? lazyIds(() => JSON.stringify(node.toJSON())));
		doc.check();
		return { doc, kept: 0, unread: [], readOnly: false, ...(doc === node && { inPlace: true }) };
	} catch {
		return readDoc(schema, node.toJSON(), makeId);
	}
}

/** The page itself has no attribute whose value the schema checks. */
const isPlain = (schema: Schema): boolean => Object.values(schema.topNodeType.spec.attrs ?? {}).every((attr) => !attr.validate);

/** True for a ProseMirror node (a document handed over as made, not as JSON). */
export const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).toJSON === 'function' && typeof (v as Node).type === 'object' && !!(v as Node).type?.schema;

/** Normalized, with block ids; marked as normal, so an editor's first change needn't check the whole page again. */
function finish(doc: Node, makeId: () => string): Node {
	const tr = new Transform(doc);
	normalizeTr(tr);
	const done = withIds(tr.doc, makeId);
	markNormal(done);
	return done;
}

/** A kept node's JSON, apart from the object the page came in: that is the app's, which may change it. */
const copied = (json: Json): Json => (!isJson(json) ? json : Array.isArray(json.content) ? { ...json, content: json.content.map(copied) } : { ...json });

class Reader {
	kept = 0;
	lost = false;
	unread = new Set<string>();
	constructor(private schema: Schema) {}

	/** The page itself: null when what it holds isn't a list of blocks. */
	page(json: Json): Json | null {
		if (json.content != null && !Array.isArray(json.content)) return null;
		return { ...json, attrs: this.withUnread(json, this.schema.topNodeType.spec.attrs) };
	}

	/** One block: itself if it reads and fits, else kept whole (or dropped, if it can't be kept). */
	block(json: Json, tooDeep = false): Node | null {
		if (tooDeep) return this.keep(json, false);
		try {
			const node = this.schema.nodeFromJSON(this.wrapInside(json, false));
			node.check();
			return node;
		} catch {
			return this.keep(json, false);
		}
	}

	/** The JSON with what can't be read inside it wrapped; `inline` says whether it sits in text. */
	private wrapInside(json: Json, inline: boolean): Json {
		if (!isJson(json)) return json;
		if (!this.readable(json)) return this.wrapJSON(json, inline);
		const known = this.schema.nodes[json.type!];
		const attrs = this.withUnread(json, known.spec.attrs);
		const marks = json.marks?.some((m) => this.withUnread(m as Json, this.schema.marks[(m as Json).type!].spec.attrs) !== (m as Json).attrs)
			? json.marks.map((m) => ({ ...(m as Json), attrs: this.withUnread(m as Json, this.schema.marks[(m as Json).type!].spec.attrs) }))
			: json.marks;
		if (attrs !== json.attrs || marks !== json.marks) json = { ...json, attrs, ...(marks && { marks }) };
		if (!Array.isArray(json.content)) return json;
		const inner = !!this.schema.nodes[json.type!]?.inlineContent;
		const content = mapped(json.content, (c) => this.wrapInside(c, inner));
		return content === json.content ? json : { ...json, content };
	}

	/** Saved attributes with those the schema doesn't have put together under `unread`, so a save writes them back. */
	private withUnread({ type, attrs }: Json, known: Record<string, unknown> | undefined | null): Record<string, unknown> | undefined {
		if (!isJson(attrs) || !known || !(UNREAD in known)) return attrs as undefined;
		let unread: Record<string, unknown> | null = null;
		for (const key of Object.keys(attrs)) if (!(key in known) && attrs[key] !== undefined) (unread ??= {})[key] = attrs[key];
		for (const key in unread) this.unread.add(`${type}.${key}`);
		return unread ? { ...attrs, [UNREAD]: unread } : attrs;
	}

	/** Its type and marks are in the schema, and it isn't an older `{ name }` mention. */
	private readable(json: Json): boolean {
		if (!json.type || !this.schema.nodes[json.type] || isNameMention(json)) return false;
		// Something beside what a node is made of (its text under another key): shown as kept, not as an empty block.
		for (const key in json) if (!PARTS.has(key) && json[key] !== undefined && json[key] !== null) return false;
		return (json.marks ?? []).every((m) => isJson(m) && typeof m.type === 'string' && !!this.schema.marks[m.type]);
	}

	private wrapJSON(json: Json, inline: boolean): Json {
		const type = inline ? UNSUPPORTED_INLINE : UNSUPPORTED_BLOCK;
		if (!this.schema.nodes[type]) throw new Error(`[editor] no ${type} node to keep a "${json.type}" in`);
		this.kept++;
		return { type, attrs: { json: copied(json) } };
	}

	private keep(json: Json, inline: boolean): Node | null {
		try {
			return this.schema.nodeFromJSON(this.wrapJSON(json, inline));
		} catch {
			this.lost = true;
			return null;
		}
	}
}

/**
 * The saved JSON of a document: `doc.toJSON()` with every kept node written back as it was read, and
 * without the attributes that are as they are when unset. Written in one pass: it runs after every
 * pause in typing. A node's attributes come last when they aren't the ones it holds (an app may
 * compare a page's text, so the order of keys stays as it has always been).
 */
export function docJSON(doc: Node): Json {
	const { cached } = doc.type.schema;
	return writeNode(doc, (cached.blockAttrDefaults ?? {}) as Attributes, (cached.markAttrDefaults ?? {}) as Attributes);
}

type Attributes = Record<string, unknown>;

function writeNode(node: Node, unset: Attributes, unsetMarks: Attributes): Json {
	const { name } = node.type;
	if ((name === UNSUPPORTED_BLOCK || name === UNSUPPORTED_INLINE) && isJson(node.attrs.json)) return node.attrs.json as Json;
	const attrs = savedAttrs(node.attrs, unset, !!node.attrs[UNREAD]);
	const own = attrs === node.attrs;
	const out: Json = { type: name };
	if (attrs && own) out.attrs = attrs;
	const { childCount } = node;
	if (childCount) {
		const content: Json[] = new Array(childCount);
		for (let i = 0; i < childCount; i++) content[i] = writeNode(node.child(i), unset, unsetMarks);
		out.content = content;
	}
	if (node.marks.length)
		out.marks = node.marks.map((mark) => {
			const marked = savedAttrs(mark.attrs, unsetMarks, UNREAD in mark.attrs);
			return marked ? { type: mark.type.name, attrs: marked } : { type: mark.type.name };
		});
	if (node.isText) out.text = node.text;
	if (attrs && !own) out.attrs = attrs;
	return out;
}

/**
 * The attributes to save: the ones the schema didn't have where they were, and none that every
 * block has (an extension's `blockAttrs`, a colour) while it's unset. The same object when nothing
 * changes; undefined for none.
 */
function savedAttrs(attrs: Attributes, unset: Attributes, putBack: boolean): Attributes | undefined {
	let drop = false;
	let any = false;
	if (putBack) {
		const { [UNREAD]: unread, ...own } = attrs;
		attrs = { ...own, ...(unread as Attributes | null) };
	}
	for (const k in attrs) {
		any = true;
		if (k !== 'id' && k in unset && attrs[k] === unset[k]) drop = true;
	}
	if (!drop) return any ? attrs : undefined;
	let out: Attributes | undefined;
	for (const k in attrs) if (k === 'id' || !(k in unset) || attrs[k] !== unset[k]) (out ??= {})[k] = attrs[k];
	return out;
}

/** The text a kept node shows: its text, or `{{name}}` for an older `{ name }` mention. */
export function keptText(json: unknown): string {
	if (!isJson(json)) return '';
	if (isNameMention(json) || json.type === 'variable') return `{{${String(json.attrs?.name ?? '')}}}`;
	if (typeof json.text === 'string') return json.text;
	const content = (json.content ?? []).filter(isJson);
	// Text runs join as they are; blocks (a table's cells) with a space between.
	return content.map(keptText).filter(Boolean).join(content.some((c) => typeof c.text === 'string') ? '' : ' ');
}
