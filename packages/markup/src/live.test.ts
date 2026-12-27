/** Duplicate's copies in the page: put after their element, kept there, and taken out with their mark. */
import { afterEach, describe, expect, it } from 'vitest';
import { BLANK_ATTR, copyText, copyWordsNode, keepEdits } from './live';
import { sourceOf } from './source';
import { configureMarkup, COPY_ATTR, markupConfig, type Mark } from './state.svelte';

const dup = (id: string, to: string, more: Partial<Mark> = {}): Mark => ({
	id,
	kind: 'duplicate',
	from: 'First line',
	to,
	element: 'p “First line”',
	at: null,
	usedFrom: [],
	quote: 'First line',
	pick: { source: null, chain: [], selector: '#first', box: { x: 0, y: 0, width: 0, height: 0 }, viewport: { width: 0, height: 0, dpr: 1 } },
	created: '2026-01-01T00:00:00Z',
	...more
});

const texts = () => [...document.querySelectorAll('main > p')].map((p) => copyText(p));

afterEach(() => (document.body.innerHTML = ''));

describe('duplicate copies', () => {
	it('go after their element (a copy of a copy after that copy) and leave with their mark', () => {
		document.body.innerHTML = '<main><p id="first">First <b>line</b></p><p>Last</p></main>';
		let marks: Mark[] = [dup('a', 'Second'), dup('b', 'Third', { after: 'a' })];
		const live = keepEdits(() => marks);
		expect(texts()).toEqual(['First line', 'Second', 'Third', 'Last']);
		const copy = live.copyOf('a')!;
		expect(copy.getAttribute(COPY_ATTR)).toBe('a');
		// The copy doesn't repeat the original's id.
		expect(copy.id).toBe('');
		expect(live.anchor('b')).toBe(live.copyOf('b'));
		marks = [marks[1]];
		live.refresh();
		expect(texts()).toEqual(['First line', 'Third', 'Last']);
		marks = [];
		live.refresh();
		expect(texts()).toEqual(['First line', 'Last']);
		live.stop();
	});

	it('come back after the page draws their element again, and go when markup stops', async () => {
		document.body.innerHTML = '<main><p id="first">First line</p></main>';
		const marks = [dup('a', 'Second')];
		const live = keepEdits(() => marks);
		expect(texts()).toEqual(['First line', 'Second']);
		// A re-render: the app draws its part again, without the copy.
		document.querySelector('main')!.innerHTML = '<p id="first">First line</p>';
		await new Promise((r) => setTimeout(r));
		expect(texts()).toEqual(['First line', 'Second']);
		live.stop();
		expect(texts()).toEqual(['First line']);
	});

	it('go before their element for a mark `before`; a blank one keeps a node to type its words in', () => {
		document.body.innerHTML = '<main><p id="first">First <b>line</b></p><p>Last</p></main>';
		const marks: Mark[] = [dup('a', '', { before: true })];
		const live = keepEdits(() => marks);
		expect(texts()).toEqual(['', 'First line', 'Last']);
		const copy = live.copyOf('a')!;
		expect(copy.hasAttribute(BLANK_ATTR)).toBe(true);
		const words = copyWordsNode(copy)!;
		expect(copy.contains(words)).toBe(true);
		words.data = 'Above';
		expect(texts()).toEqual(['Above', 'First line', 'Last']);
		live.stop();
	});
});

describe('a page is gone through once', () => {
	const FILE = 'src/Page.svelte';
	let looked = 0;
	/** An element from a line of the source, counting each time its line is asked for. */
	const part = (tag: string, line: number | null, ...inside: (Node | string)[]) => {
		const el = document.createElement(tag);
		const meta: object | undefined = line === null ? undefined : { loc: { file: FILE, line, column: 0 }, parent: null };
		Object.defineProperty(el, '__svelte_meta', { get: () => (looked++, meta) });
		el.append(...inside);
		return el;
	};
	const edit = (line: number, from: string, to: string): Mark => ({ id: `${line}-${from}`, kind: 'edit', field: 'text', from, to, element: 'p', at: `${FILE}:${line}:1`, usedFrom: [], created: '2026-01-01T00:00:00Z' });
	const settle = () => new Promise((r) => setTimeout(r));

	it('a letter typed in an edit looks at the parts it’s about, not at the page', () => {
		for (let i = 0; i < 500; i++) document.body.append(part('p', 10 + i, 'Other'));
		document.body.append(part('p', 1, 'Old'), part('p', 1, 'Old'));
		const mark = edit(1, 'Old', 'New');
		const live = keepEdits(() => [mark]);
		expect(looked).toBeGreaterThan(500);
		looked = 0;
		for (const to of ['Newe', 'Newer', 'Newer ', 'Newer w']) {
			for (const p of document.querySelectorAll('p')) if (p.textContent === mark.to) p.firstChild!.nodeValue = to;
			mark.to = to;
			live.refresh(true);
			// The first letter goes through the page.
			if (to === 'Newe') looked = 0;
		}
		expect(looked).toBeLessThan(20);
		expect([...document.querySelectorAll('p')].slice(-2).map((p) => p.textContent)).toEqual(['Newer w', 'Newer w']);
		live.stop();
	});

	it('and at every other change to a mark, for a part that got its source with nothing added to the page', () => {
		document.body.innerHTML = '<p>Old</p>';
		const p = document.querySelector('p')!;
		let marks = [edit(1, 'Old', 'New')];
		const live = keepEdits(() => marks);
		live.refresh(true);
		live.refresh(true);
		expect(p.textContent).toBe('Old');
		// Svelte takes over a part drawn on the server.
		Object.assign(p, { __svelte_meta: { loc: { file: FILE, line: 1, column: 0 }, parent: null } });
		marks = [...marks, edit(2, 'Other', 'Another')].slice(0, 1);
		live.refresh();
		expect(p.textContent).toBe('New');
		live.stop();
	});

	it('leaves alone words that aren’t for reading, and those in a copy', () => {
		document.body.append(part('p', 1, 'Old'), part('div', 1, Object.assign(document.createElement('style'), { textContent: 'Old' }), Object.assign(document.createElement('template'), { textContent: 'Old' })));
		const copy = part('p', 1, 'Old');
		copy.setAttribute(COPY_ATTR, 'x');
		document.body.append(copy);
		const live = keepEdits(() => [edit(1, 'Old', 'New')]);
		expect([...document.querySelectorAll('p, style, template')].map((el) => el.textContent)).toEqual(['New', 'Old', 'Old', 'Old']);
		live.stop();
	});

	it('takes in a part that came since the last change, for every mark', async () => {
		let marks = [edit(1, 'Old', 'New')];
		const live = keepEdits(() => marks);
		// Added and not told of yet when a mark is changed: its other words are found in their turn.
		const late = part('div', 1, 'Old', part('p', 2, 'Older'));
		document.body.append(late);
		marks = [edit(1, 'Old', 'New'), edit(2, 'Older', 'Newer')];
		live.refresh(true);
		late.append('Old');
		await settle();
		expect(late.textContent).toBe('NewNewerNew');
		live.stop();
	});

	it('puts a note on one part and a copy in once, whatever comes together', async () => {
		const note: Mark = { ...edit(1, '', ''), id: 'note', kind: 'note', note: 'Too long', quote: 'Words' };
		const marks = [note, { ...dup('copy', 'Copied', { at: `${FILE}:1:1`, quote: 'Words' }) }];
		const live = keepEdits(() => marks);
		const [first, second] = [part('p', 1, 'Words'), part('p', 1, 'Words')];
		document.body.append(first, second);
		await settle();
		expect(live.anchor('note')).toBe(first);
		expect([...document.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Words', 'Copied', 'Words']);
		live.stop();
	});

	it('takes a property off a part once its mark no longer sets it', () => {
		const p = part('p', 1, 'Words');
		document.body.append(p);
		const style = (styles: string[]): Mark => ({ ...edit(1, '', ''), id: 'style', kind: 'style', styles: Object.fromEntries(styles.map((prop) => [prop, { from: '', to: prop === 'color' ? 'red' : '4px' }])) });
		let marks = [style(['color', 'margin-top'])];
		const live = keepEdits(() => marks);
		expect([p.style.color, p.style.marginTop]).toEqual(['red', '4px']);
		marks = [style(['color'])];
		live.refresh(true);
		expect([p.style.color, p.style.marginTop]).toEqual(['red', '']);
		live.stop();
		expect(p.style.color).toBe('');
	});

	it('names a part’s file by the settings as they are now', () => {
		const p = part('p', 1, 'Old');
		document.body.append(p);
		const was = markupConfig.base;
		try {
			expect(sourceOf(p)?.at).toBe(`${FILE}:1:1`);
			configureMarkup({ base: 'apps/web' });
			expect(sourceOf(p)?.at).toBe(`apps/web/${FILE}:1:1`);
		} finally {
			markupConfig.base = was;
		}
	});

	it('and again after any change that can bring a part, take one away or say it’s another’s', async () => {
		let seed = 11;
		const int = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		const LINES = [1, 2, 3, null];
		const make = (depth: number): HTMLElement => {
			const el = part(['p', 'div', 'script'][int(9) ? int(2) : 2], LINES[int(4)]);
			if (el instanceof HTMLScriptElement) el.type = 'text/plain';
			for (let i = int(4); i > 0; i--) el.append(depth < 3 && int(2) ? make(depth + 1) : ['Old', ' Old ', 'Older', ''][int(4)]);
			return el;
		};
		/** Every place that says the old words of a mark about its line: there should be none left. */
		const missed = (marks: Mark[]) => {
			const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
			const out: string[] = [];
			for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null) {
				let el = t.parentElement!;
				if (el.closest('script, [data-markup-ui]')) continue;
				while (el !== document.body && !(el as { __svelte_meta?: unknown }).__svelte_meta) el = el.parentElement!;
				const line = (el as { __svelte_meta?: { loc: { line: number } } }).__svelte_meta?.loc.line;
				if (marks.some((m) => m.at === `${FILE}:${line}:1` && m.from === t.data.trim())) out.push(`${line}: ${t.data}`);
			}
			return out;
		};
		for (let page = 0; page < 60; page++) {
			document.body.replaceChildren(make(0), make(0), make(0));
			let marks = [edit(1, 'Old', 'New')];
			const live = keepEdits(() => marks);
			for (let step = 0; step < 12; step++) {
				const all = [...document.body.querySelectorAll<HTMLElement>('*')];
				const one = all[int(all.length)];
				const other = all[int(all.length)];
				const what = int(7);
				if (what === 0) one?.append(make(1));
				else if (what === 1) one?.remove();
				else if (what === 2 && one && other && !other.contains(one)) one.append(other);
				else if (what === 3) one?.toggleAttribute('data-markup-ui');
				else if (what === 4 && one?.firstChild instanceof Text) one.firstChild.data = 'Old';
				else if (what === 5) one?.replaceChildren('Old', make(2));
				else marks = [edit(1, 'Old', 'New'), ...[2, 3].filter(() => int(2)).map((line) => edit(line, ['Old', 'Older'][int(2)], 'Newest'))];
				// At once, before the page's changes are told, or in their turn.
				live.refresh(!!int(3));
				expect(missed(marks)).toEqual([]);
				if (int(2)) await settle();
			}
			live.stop();
		}
	});
});
