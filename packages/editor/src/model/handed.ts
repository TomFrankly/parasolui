/**
 * The JSON an editor hands back, known again when it comes back. An app often keeps a page's JSON
 * in Svelte state (MemorySource's `bodies`), so what comes back as the `doc` prop is a deep proxy
 * of it: reading that whole (to compare it, to open the page again) makes a signal per node, which
 * on a long page costs more than the read itself, and its own save coming back is read whole
 * after every pause in typing.
 *
 * `markHanded(json, doc)` puts the JSON itself on it under a symbol that isn't writable, so a
 * Svelte proxy passes it through untouched (no signal, no proxy), and keeps the document it was
 * made from. `handedRaw(input)` gives that plain JSON back from the proxy or the JSON alike, and
 * `handedDoc(raw)` the document. Not enumerable and keyed by a symbol, so JSON.stringify,
 * structuredClone and `$state.snapshot` never see it: the saved page is the same.
 *
 * An app may also change what it was handed in place (the blocks a hand-over says changed, put in the
 * page it keeps). That's another page then, and `handedRaw` doesn't know it.
 */
import type { Node } from 'prosemirror-model';

const RAW = Symbol.for('editor.handed');
/** The document each was made from, and the blocks it had. */
const docs = new WeakMap<object, { doc: Node; blocks: readonly unknown[] | undefined }>();
const blocksOf = (json: object) => (json as { content?: unknown[] }).content;

export function markHanded<T>(json: T, doc: Node): T {
	if (typeof json !== 'object' || json === null || Object.isFrozen(json)) return json;
	Object.defineProperty(json, RAW, { value: json, enumerable: false, writable: false, configurable: false });
	docs.set(json, { doc, blocks: blocksOf(json)?.slice() });
	return json;
}

/**
 * Whether what a state proxy holds is still what's in `raw`, the object it was made from: a proxy keeps what's put in it to
 * itself. Its values are read as property descriptors, which make no signals, and are `raw`'s own wherever nothing read or
 * changed them, so an untouched page takes one look.
 */
function untouched(held: unknown, raw: unknown): boolean {
	if (held === raw) return true;
	if (typeof held !== 'object' || typeof raw !== 'object' || !held || !raw) return false;
	const at = (k: PropertyKey) => untouched(Object.getOwnPropertyDescriptor(held, k)?.value, (raw as Record<PropertyKey, unknown>)[k]);
	if (Array.isArray(raw)) {
		if (!Array.isArray(held) || held.length !== raw.length) return false;
		for (let i = 0; i < raw.length; i++) if (!at(i)) return false;
		return true;
	}
	const keys = Object.keys(raw);
	return Object.keys(held).length === keys.length && keys.every(at);
}

/** The plain JSON an editor handed back, if `input` is it (or a state proxy of it) and it wasn't changed since. */
export function handedRaw(input: unknown): object | undefined {
	if (typeof input !== 'object' || input === null) return undefined;
	const raw = (input as Record<symbol, unknown>)[RAW];
	if (typeof raw !== 'object' || raw === null) return undefined;
	const made = docs.get(raw);
	const blocks = blocksOf(raw);
	if (made && (blocks?.length !== made.blocks?.length || blocks?.some((b, i) => b !== made.blocks![i]))) return undefined;
	return untouched(input, raw) ? raw : undefined;
}

/** The document that handed JSON was made from. */
export const handedDoc = (raw: object | undefined): Node | undefined => (raw ? docs.get(raw)?.doc : undefined);
