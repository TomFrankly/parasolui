/**
 * Find and replace: the matches as decorations, the current one marked, and the commands the find
 * bar (ui/FindBar.svelte) runs. Off unless an app asks for it (PageEditor's `find`), so ⌘F stays
 * the browser's everywhere else.
 *
 * The matches live in the plugin's own state; after a change only the blocks it touched are
 * searched again. A match may
 * cross a mark (`half**bold**`), not only sit in one text node; Replace keeps the marks of the
 * text it replaces; Replace All is one undo step. Also:
 * ⌘G and ⇧⌘G step from the page too (the bar's own keys cover the bar and the rest of the window),
 * selecting the match so typing replaces it, as TextEdit's ⌘G does.
 */
import type { Node } from 'prosemirror-model';
import { Plugin, PluginKey, TextSelection, type Command, type EditorState, type Transaction } from 'prosemirror-state';
import { Decoration, type EditorView } from 'prosemirror-view';
import { decorateAll, forView, rebuilt, redecorate, type BlockDecorations, type BuildDecorations } from '../../core/decorations';
import type { Extension } from '../../core/extension';
import { nodesIn } from '../../model/blocks';
import { changedSpan } from '../../model/changes';
import { atomic } from '../history';
import { scrollerOf, scrollToPos } from '../scroll';

export type Match = { from: number; to: number };
export type FindState = {
	query: string;
	caseSensitive: boolean;
	matches: Match[];
	/** The current match, or -1 when there are none. */
	index: number;
};

/** What stands in the searched text for anything that isn't text (a picture, a mention, a line break). */
const OBJECT = '￼';

/**
 * Every place `query` occurs in the document's text, in order. A match never spans two blocks or
 * anything that isn't text, but may cross marks (`half**bold**`).
 */
export function findMatches(doc: Node, query: string, caseSensitive = false): Match[] {
	return matchesIn(doc, 0, doc.content.size, query, caseSensitive);
}

/** The matches in the blocks between two places in the page. */
function matchesIn(doc: Node, from: number, to: number, query: string, caseSensitive: boolean): Match[] {
	if (!query) return [];
	const want = caseSensitive ? query : query.toLowerCase();
	const out: Match[] = [];
	nodesIn(doc, from, to, (node, pos) => {
		if (!node.isTextblock) return true;
		// The block's text, with a stand-in for anything that isn't text.
		let text = '';
		node.forEach((child) => (text += child.isText ? child.text! : OBJECT));
		const hay = caseSensitive ? text : text.toLowerCase();
		// Lower-casing can change a string's length (İ); then the positions are no longer one per character.
		if (hay.length !== text.length) return false;
		let i = hay.indexOf(want);
		if (i === -1) return false;
		// Where each character sits: one after another, unless something in the block is wider than the one that stands in for it.
		let at = (k: number) => pos + 1 + k;
		if (text.length !== node.content.size) {
			const places: number[] = [];
			node.forEach((child, offset) => {
				for (let k = 0; k < (child.isText ? child.text!.length : 1); k++) places.push(pos + 1 + offset + k);
			});
			at = (k) => places[k];
		}
		for (; i !== -1; i = hay.indexOf(want, i + want.length)) out.push({ from: at(i), to: at(i + want.length - 1) + 1 });
		return false;
	});
	return out;
}

/** The first of `matches` (in order, none over another) that ends after `pos`; how many there are when none does. */
function firstPast(matches: readonly Match[], pos: number): number {
	let lo = 0;
	let hi = matches.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (matches[mid].to > pos) hi = mid;
		else lo = mid + 1;
	}
	return lo;
}

/** The matches after `tr`: found again in the blocks it touched (a match is never in two), the ones after them moved along. */
function matchesAfter(was: Match[], tr: Transaction, query: string, caseSensitive: boolean): Match[] {
	const span = changedSpan([tr]);
	if (!span) return was;
	const grew = tr.doc.content.size - tr.before.content.size;
	const first = firstPast(was, span.from);
	const next = firstPast(was, span.to - grew);
	const found = matchesIn(tr.doc, span.from, span.to, query, caseSensitive);
	const after = grew ? was.slice(next).map((m) => ({ from: m.from + grew, to: m.to + grew })) : was.slice(next);
	return was.slice(0, first).concat(found, after);
}

export const findKey = new PluginKey<FindState>('find');
const EMPTY: FindState = { query: '', caseSensitive: false, matches: [], index: -1 };

type FindMeta = { query?: string; caseSensitive?: boolean; index?: number };

/** The first match at or after `pos`, so a new search starts where the reader is. */
const nearest = (matches: Match[], pos: number) => {
	if (!matches.length) return -1;
	const i = firstPast(matches, pos);
	return i === matches.length ? 0 : i;
};

/** The matches' highlights in the blocks between two places. */
const highlights =
	({ matches, index }: FindState): BuildDecorations =>
	(_doc, { from, to }) => {
		const out: Decoration[] = [];
		for (let i = firstPast(matches, from); i < matches.length && matches[i].from < to; i++) out.push(Decoration.inline(matches[i].from, matches[i].to, { class: i === index ? 'pm-find-match pm-find-current' : 'pm-find-match' }));
		return out;
	};
/** Each search's highlights, kept so the next change or step draws only the blocks it touches. */
const drawn = new WeakMap<FindState, BlockDecorations>();

/** Who wants to know when a view's search changes (the find bar's count). */
const listeners = new WeakMap<EditorView, Set<() => void>>();
/** Calls `fn` whenever `view`'s matches or current match change. Returns the way to stop. */
export function onFindChange(view: EditorView, fn: () => void): () => void {
	const set = listeners.get(view) ?? new Set();
	listeners.set(view, set);
	set.add(fn);
	return () => void set.delete(fn);
}

export function findPlugin(): Plugin<FindState> {
	return new Plugin<FindState>({
		key: findKey,
		view: () => ({
			update(view, prev) {
				if (findKey.getState(prev) !== findKey.getState(view.state)) listeners.get(view)?.forEach((fn) => fn());
			},
		}),
		state: {
			init: () => EMPTY,
			apply(tr, old, _prev, next): FindState {
				const meta = tr.getMeta(findKey) as FindMeta | undefined;
				// Nothing searched for: typing costs nothing.
				if (!meta && (!tr.docChanged || !old.query)) return old;
				const query = meta?.query ?? old.query;
				const caseSensitive = meta?.caseSensitive ?? old.caseSensitive;
				if (!query) return old.query || old.caseSensitive !== caseSensitive ? { ...EMPTY, caseSensitive } : old;
				const same = query === old.query && caseSensitive === old.caseSensitive;
				const matches = !same ? findMatches(next.doc, query, caseSensitive) : tr.docChanged ? matchesAfter(old.matches, tr, query, caseSensitive) : old.matches;
				let index: number;
				if (meta?.index !== undefined) index = matches.length ? ((meta.index % matches.length) + matches.length) % matches.length : -1;
				else if (meta) index = nearest(matches, next.selection.from);
				else {
					// The text changed: stay on the match that was current, or the one that took its place.
					const was = old.matches[old.index];
					index = was ? nearest(matches, tr.mapping.map(was.from, -1)) : nearest(matches, next.selection.from);
				}
				const now: FindState = { query, caseSensitive, matches, index };
				const before = same ? drawn.get(old) : undefined;
				if (before && matches.length) {
					const build = highlights(now);
					let set = redecorate(before, tr, build);
					// The blocks the current mark left and went to.
					for (const at of [old.matches[old.index] && tr.mapping.map(old.matches[old.index].from), matches[index].from]) if (at !== undefined) set = rebuilt(set, at, at + 1, build);
					drawn.set(now, set);
				}
				return now;
			},
		},
		props: {
			decorations(state) {
				const s = findKey.getState(state);
				if (!s?.matches.length) return null;
				let set = drawn.get(s);
				if (!set) drawn.set(s, (set = decorateAll(state.doc, highlights(s))));
				return forView(set);
			},
		},
	});
}

export const findState = (state: EditorState): FindState => findKey.getState(state) ?? EMPTY;

/** Searches for `query` (with or without case); the current match is the first after the caret. */
export function setSearch(view: EditorView, query: string, caseSensitive: boolean) {
	view.dispatch(view.state.tr.setMeta(findKey, { query, caseSensitive } satisfies FindMeta));
	revealCurrent(view);
}

/**
 * Moves to the next match (or, with -1, the one before), round from the end to the start. With
 * `select` the match becomes the selection (stepping from the page: typing then replaces it).
 */
export function stepMatch(view: EditorView, dir: 1 | -1, select = false): boolean {
	const s = findState(view.state);
	if (!s.matches.length) return false;
	const tr = view.state.tr.setMeta(findKey, { index: s.index + dir } satisfies FindMeta);
	if (select) {
		const n = s.matches.length;
		const m = s.matches[(((s.index + dir) % n) + n) % n];
		tr.setSelection(TextSelection.create(tr.doc, m.from, m.to));
	}
	view.dispatch(tr);
	revealCurrent(view);
	return true;
}

/** `text` in place of `m`, in the marks of the text it replaces (of its first letter). */
function replaceAt(tr: Transaction, m: Match, text: string) {
	const marks = tr.doc.nodeAt(m.from)?.marks ?? [];
	if (text) tr.replaceWith(m.from, m.to, tr.doc.type.schema.text(text, marks));
	else tr.delete(m.from, m.to);
}

/** Replaces the current match and moves to the next. One undo step. */
export function replaceCurrent(view: EditorView, text: string): boolean {
	const s = findState(view.state);
	const m = s.matches[s.index];
	if (!m) return false;
	const tr = view.state.tr;
	replaceAt(tr, m, text);
	// The next match is the first after what was put in.
	const matches = matchesAfter(s.matches, tr, s.query, s.caseSensitive);
	tr.setMeta(findKey, { index: nearest(matches, m.from + text.length) } satisfies FindMeta);
	view.dispatch(atomic(tr, 'Replace'));
	revealCurrent(view);
	return true;
}

/** Replaces every match, as one undo step. Returns how many it replaced. */
export function replaceAll(view: EditorView, text: string): number {
	const { matches } = findState(view.state);
	if (!matches.length) return 0;
	const tr = view.state.tr;
	for (const m of [...matches].reverse()) replaceAt(tr, m, text);
	view.dispatch(atomic(tr, 'Replace All'));
	return matches.length;
}

/** Ends the search: no more highlights. With `selectCurrent` the current match becomes the selection, so Escape leaves the reader there. */
export function clearSearch(view: EditorView, selectCurrent: boolean) {
	const s = findState(view.state);
	const m = s.matches[s.index];
	const tr = view.state.tr.setMeta(findKey, { query: '' } satisfies FindMeta);
	if (selectCurrent && m) tr.setSelection(TextSelection.create(tr.doc, m.from, m.to));
	view.dispatch(tr);
}

/** Scrolls the current match to the middle of its pane, when it's out of sight. */
function revealCurrent(view: EditorView) {
	const s = findState(view.state);
	const m = s.matches[s.index];
	if (!m || typeof window === 'undefined') return;
	let r: { top: number; bottom: number };
	try {
		r = view.coordsAtPos(m.from);
	} catch {
		return;
	}
	const scroller = scrollerOf(view.dom.parentElement);
	const page = scroller === document.scrollingElement || scroller === document.documentElement;
	const box = page ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
	// 64: the find bar sits over the top of the page.
	if (r.top >= box.top + 64 && r.bottom <= box.bottom - 16) return;
	scrollToPos(view, m.from, { mode: 'centre' });
}

/** What the find bar gives the keys: open it, step, and whether it shows. */
export type FindBarControls = { open: (view: EditorView) => void; shown: () => boolean };
const bars = new WeakMap<EditorView, FindBarControls>();

/** The find bar of `view` says it's there (ui/FindBar.svelte). Returns the way to leave. */
export function registerFindBar(view: EditorView, controls: FindBarControls): () => void {
	bars.set(view, controls);
	return () => {
		if (bars.get(view) === controls) bars.delete(view);
	};
}

/** ⌘F: opens the find bar with the selected text. Without a bar, the key goes on (the browser's find). */
export const openFind: Command = (_state, dispatch, view) => {
	const bar = view && bars.get(view);
	if (!bar) return false;
	if (dispatch) bar.open(view);
	return true;
};

/** ⌘G and ⇧⌘G from the page while the find bar shows: the next or previous match, selected. */
const step =
	(dir: 1 | -1): Command =>
	(state, dispatch, view) => {
		const bar = view && bars.get(view);
		if (!bar?.shown() || !findState(state).matches.length) return false;
		if (dispatch && view) stepMatch(view, dir, true);
		return true;
	};

/** Find and replace (the decorations, the commands and ⌘F, ⌘G, ⇧⌘G). The bar is ui/find-ui.ts's. */
export const find: Extension = {
	name: 'find',
	commands: () => ({
		'find.open': { run: openFind, label: 'Find and Replace', keys: ['Mod-f'], step: false },
		'find.next': { run: step(1), label: 'Next Match', keys: ['Mod-g'], step: false },
		'find.previous': { run: step(-1), label: 'Previous Match', keys: ['Shift-Mod-g'], step: false },
	}),
	keys: () => ({
		'Mod-f': { run: 'find.open' },
		'Mod-g': { run: 'find.next' },
		'Shift-Mod-g': { run: 'find.previous' },
	}),
	plugins: () => [{ plugin: findPlugin(), priority: 30 }],
};
