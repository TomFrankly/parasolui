/** The look a page's CSS gives an element, which a browser's copy writes into its style, isn't formatting on its words. */
import { DOMParser as PMDOMParser } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';
import { schema } from '../../presets/page';
import { externalHtmlBody } from './external-html';

/** Each run of text with its marks but the link's: `text[strong,em]`. */
function marked(html: string): string {
	const out: string[] = [];
	PMDOMParser.fromSchema(schema)
		.parse(externalHtmlBody(html))
		.descendants((n) => {
			const marks = n.marks.map((m) => m.type.name).filter((m) => m !== 'link');
			if (n.isText) out.push(n.text!.trim() + (marks.length ? `[${marks.join()}]` : ''));
		});
	return out.join('|');
}
const COMPUTED = 'color: rgb(0, 0, 0); font-family: Inter; letter-spacing: normal; orphans: 2; widows: 2; text-transform: none; ';

describe("a page's own look", () => {
	it.each([
		['a heading', '<h2 style="box-sizing: border-box; font-weight: 700">Rule 1</h2>', 'Rule 1'],
		['a heading with a span', '<h3 style="font-weight: 600"><span style="font-weight: 600">Rule 1</span></h3>', 'Rule 1'],
		['part of a heading', `<h2 style="${COMPUTED}font-weight: 700">Set</h2>`, 'Set'],
		['part of an italic quote, with a link in it', `<span style="${COMPUTED}font-style: italic">Your </span><a href="https://a.example/" style="${COMPUTED}font-style: italic">brain</a><span style="${COMPUTED}font-style: italic"> is</span>`, 'Your|brain|is'],
		['a header cell', '<table><tr><th style="font-weight: 700">Day</th></tr><tr><td>Mon</td></tr></table>', 'Day|Mon'],
		['a link', '<p>See <a href="https://a.example/" style="font-weight: 600; text-decoration: underline">this</a></p>', 'See|this'],
		["Google Docs' link", '<p><a href="https://a.example/" style="text-decoration:none"><span style="color:#1155cc;text-decoration:underline">this</span></a></p>', 'this'],
		['a quote', '<blockquote style="font-style: italic"><p style="font-style: italic">Your brain</p></blockquote>', 'Your brain'],
		['a quote of several paragraphs', '<blockquote><div><p style="font-style: italic">Your</p><p style="font-style: italic">brain</p></div></blockquote>', 'Your|brain'],
		['Medium text', '<p><span style="font-weight: 500">Body</span></p>', 'Body'],
		['tags styled plain', '<p><b style="font-weight: 400">a</b> <em style="font-style: normal">b</em> <u style="text-decoration: none">c</u></p>', 'a b c'],
	])('%s stays plain', (_, html, text) => {
		expect(marked(html)).toBe(text);
	});
});

describe('elements with no style of their own', () => {
	it('an equation in a page is read past', () => {
		expect(marked('<p>a <a href="https://a.example/"><math style="text-decoration: underline"><mi style="orphans: 2; widows: 2">x</mi></math></a> b</p>')).toContain('a|');
	});
	it('a page of blocks in one plain `<b>`, as Google Docs wraps a copy, keeps every block', () => {
		const n = 3000;
		const body = externalHtmlBody(`<b style="font-weight:normal">${'<p>a</p>'.repeat(n)}</b>`);
		expect(body.children.length).toBe(n);
	});
});

describe('formatting on words', () => {
	it.each([
		['bold by its tag, in a heading', '<h2 style="font-weight: 600">Rule <strong style="font-weight: 700">1</strong></h2>', 'Rule|1[strong]'],
		['bold copied with every style written out', `<p>a <strong style="${COMPUTED}font-weight: 700">b</strong></p>`, 'a|b[strong]'],
		["Google Docs' styles", '<b style="font-weight:normal"><p><span style="font-weight:400">a </span><span style="font-weight:700">b</span><span style="font-style:italic">c</span><span style="text-decoration:underline">d</span><span style="text-decoration:line-through">e</span></p></b>', 'a|b[strong]|c[em]|d[underline]|e[strikethrough]'],
		['bold and italic in a link', '<p><a href="https://a.example/" style="text-decoration: underline"><strong>b</strong><em>c</em></a></p>', 'b[strong]|c[em]'],
		['bold words by their style, in a sentence copied with every style written out', `<span style="${COMPUTED}font-weight: 400">a </span><span style="${COMPUTED}font-weight: 700">b</span><span style="${COMPUTED}font-weight: 400"> c</span>`, 'a|b[strong]|c'],
		['bold by its tag, shown in Medium', '<p>a <strong style="font-weight: 500">b</strong></p>', 'a|b[strong]'],
		['italic by its tag, in part of an italic quote', `<span style="${COMPUTED}font-style: italic">a </span><em style="${COMPUTED}">b</em>`, 'a|b[em]'],
		['bold in a link by its style', '<p><a href="https://a.example/" style="text-decoration: none"><span style="font-weight: 700; text-decoration: underline">b</span></a></p>', 'b[strong]'],
		// (A header cell's text comes the same: nothing tells them apart.)
		...[['bold', 'font-weight: 700', 'strong'], ['italic', 'font-style: italic', 'em'], ['struck', 'text-decoration: line-through', 'strikethrough'], ['underlined', 'text-decoration: underline', 'underline']].map(([what, css, mark]) => [`a ${what} word copied alone`, `<span style="${COMPUTED}${css}; display: inline !important">word</span>`, `word[${mark}]`]),
		['a line through every piece', `<span style="${COMPUTED}text-decoration: line-through">a </span><span style="${COMPUTED}text-decoration: line-through">b</span>`, 'a b[strikethrough]'],
		['a line through a link', '<p><a href="https://a.example/" style="text-decoration: line-through">this</a> <a href="https://a.example/"><span style="text-decoration: underline line-through">that</span></a></p>', 'this[strikethrough]||that[strikethrough]'],
		['an italic link', '<p>See <a href="https://a.example/" style="font-style: italic">this</a></p>', 'See|this[em]'],
		['one bold paragraph of a quote', '<blockquote><p>a</p><p style="font-weight: 700">b</p><p style="font-weight: 400">c</p></blockquote>', 'a|b[strong]|c'],
		['a bold word in a quote', '<blockquote style="font-style: italic"><p style="font-style: italic">a <b>b</b></p></blockquote>', 'a|b[strong]'],
	])('%s stays', (_, html, text) => {
		expect(marked(html)).toBe(text);
	});
});
