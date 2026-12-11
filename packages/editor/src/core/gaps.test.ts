// The gap classes a block gets from the block before it (gaps.ts): right for every pair of
// kinds, the same where blocks are drawn without the editor, still right after any change, and
// the stylesheets key no gap on a sibling combinator (which restyles every later block).
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Node } from 'prosemirror-model';
import { EditorState } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { afterEach, describe, expect, it } from 'vitest';
import { at, bullet, cleanup, code, doc, editorWith, h1, h2, h3, hr, img, numbered, p, page, quote, todo, type Child } from '../testing';
import { previewFragment } from '../ui/preview';
import { blockGapsKey, blockGapsPlugin } from './gaps';

afterEach(cleanup);

/** One block of every kind whose gap differs, at the top and nested. */
const KINDS: (() => Child)[] = [
	() => p('a'),
	() => p(),
	() => p(1, 'a'),
	() => h1('a'),
	() => h2('a'),
	() => h3('a'),
	() => h2(1, 'a'),
	() => bullet('a'),
	() => bullet(1, 'a'),
	() => numbered('a'),
	() => todo(1, 'a'),
	() => quote(p('a'), bullet('b'), bullet('c')),
	() => code('a'),
	() => hr(),
	() => img(),
	() => page('p1', 'A page'),
	() => at(1, page('p2', 'A page')),
];

/** Every ordered pair of kinds, one after the other. */
const everyPair = () => doc(...KINDS.flatMap((a) => KINDS.map((b) => [a(), b()])).flat());

const gaps = (el: Element) => [...el.classList].filter((c) => c.startsWith('pm-after-')).sort().join(' ');

/** Each block's gap classes, in the page's order, quotes' lines too. */
function drawn(view: EditorView): string[] {
	const out: string[] = [];
	view.state.doc.descendants((node, pos) => {
		if (!node.isBlock) return false;
		out.push(`${node.type.name} ${gaps(view.nodeDOM(pos) as Element)}`);
		return !node.isTextblock;
	});
	return out;
}

/** The plugin's classes, as [from, to, class]. */
const classes = (state: EditorState) => blockGapsKey.getState(state)!.find().map((d) => [d.from, d.to, (d as unknown as { type: { attrs: { class: string } } }).type.attrs.class]);
/** The classes a page opened with this document gets. */
const fresh = (doc: Node) => classes(EditorState.create({ doc, plugins: [blockGapsPlugin()] }));

describe('gap classes', () => {
	it('come from the block before: a run of rows, the text under a heading, nested blocks, pages', () => {
		const view = editorWith(doc(bullet('a'), bullet('b'), h2('c'), p('d'), p(1, 'e'), bullet('f'), page('p1'), page('p2'), p('g')));
		expect(drawn(view)).toEqual([
			'flat_list_item ',
			'flat_list_item pm-after-row',
			'heading pm-after-row',
			'paragraph pm-after-heading',
			'paragraph ',
			'flat_list_item pm-after-nested',
			'page pm-after-row',
			'page pm-after-page',
			'paragraph pm-after-page',
		]);
	});

	it('are the same in a page preview as in the editor, for every pair of kinds', () => {
		const view = editorWith(everyPair());
		const json = view.state.doc.toJSON();
		const tops = [...previewFragment(json).children];
		expect(tops.map(gaps)).toEqual([...view.dom.children].map(gaps));
		const inQuotes = (root: ParentNode) => [...root.querySelectorAll('blockquote > *')].map(gaps);
		const box = document.createElement('div');
		box.append(previewFragment(json));
		expect(inQuotes(box)).toEqual(inQuotes(view.dom));
	});

	it('stay right after a block is split, deleted, nested or changed, anywhere in the page', () => {
		const view = editorWith(everyPair());
		const n = view.state.doc.childCount;
		for (let i = 1; i < n - 1; i += 3) {
			const { doc: d, schema } = view.state;
			let pos = 0;
			for (let k = 0; k < i; k++) pos += d.child(k).nodeSize;
			const node = d.child(i);
			const tr = view.state.tr;
			if (i % 4 === 1) tr.delete(pos, pos + node.nodeSize);
			else if (i % 4 === 2) tr.insert(pos, schema.nodes.flat_list_item.create(null, schema.text('new')));
			else if (i % 4 === 3 && 'depth' in node.attrs) tr.setNodeAttribute(pos, 'depth', node.attrs.depth ? 0 : 1);
			else tr.insert(pos + node.nodeSize, schema.nodes.heading.create({ level: 2 }, schema.text('new')));
			view.dispatch(tr);
			expect(classes(view.state), `after a change at block ${i}`).toEqual(fresh(view.state.doc));
		}
		expect(drawn(view)).toEqual(drawn(editorWith({ node: view.state.doc, tags: {} })));
	});
});

describe('the editor’s stylesheets', () => {
	const pkg = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
	const files = (dir: string): string[] =>
		readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.(css|svelte)$/.test(e.name) ? [join(dir, e.name)] : []));

	it('use no `+` or `~` combinator: on each insert Chrome restyles every block such a rule could match', () => {
		const found: string[] = [];
		for (const file of [...files(join(pkg, 'styles')), ...files(join(pkg, 'src'))]) {
			let css = readFileSync(file, 'utf8');
			if (file.endsWith('.svelte')) css = [...css.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
			css = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""');
			// Selectors: what comes before each `{`, without the `an+b` of :nth-*() and attribute matchers (`~=`).
			for (const m of css.matchAll(/([^{};]+)\{/g)) {
				const sel = m[1].trim();
				if (sel.startsWith('@')) continue;
				const bare = sel.replace(/:nth-[a-z-]+\([^)]*\)/g, '').replace(/~=/g, '=');
				if (/[+~]/.test(bare)) found.push(`${file.slice(pkg.length + 1)}: ${sel}`);
			}
		}
		expect(found).toEqual([]);
	});
});
