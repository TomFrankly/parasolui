/** The first words of a part, read without the rest of them. */
import { expect, it } from 'vitest';
import { startOfText } from './words';

/** What it stands in for: every word the part says, as one line. */
const allText = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

it('says what the whole text starts with, however the words are split up', () => {
	let seed = 7;
	const int = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
	const WORDS = ['', ' ', '\n\t', 'a', ' b ', 'One two', 'x\u00a0y', 'é', '👩‍👩‍👧', 'مرحبا ', 'long '.repeat(12)];
	const fill = (el: Element, depth: number) => {
		for (let i = int(5); i > 0; i--) {
			const kind = int(6);
			if (kind === 0) el.append(document.createComment('not words'));
			else if (kind > 3 && depth < 3) el.append(fill(document.createElement('b'), depth + 1));
			else el.append(WORDS[int(WORDS.length)]);
		}
		return el;
	};
	for (let i = 0; i < 2000; i++) {
		const el = fill(document.createElement('p'), 0);
		const all = allText(el);
		for (const n of [0, 1, 40, 48]) {
			expect(startOfText(el, n).slice(0, n)).toBe(all.slice(0, n));
			// Whether it says more than that is known too.
			expect(startOfText(el, n).length > n).toBe(all.length > n);
		}
	}
});

it('stops reading once it has them', () => {
	const el = document.createElement('div');
	for (let i = 0; i < 1000; i++) el.append(document.createElement('p'));
	for (const p of el.children) p.append('Twenty letters of it');
	let read = 0;
	const data = Object.getOwnPropertyDescriptor(CharacterData.prototype, 'data')!;
	Object.defineProperty(CharacterData.prototype, 'data', { ...data, get() { return read++, data.get!.call(this); } });
	try {
		startOfText(el, 40);
	} finally {
		Object.defineProperty(CharacterData.prototype, 'data', data);
	}
	expect(read).toBe(3);
});
