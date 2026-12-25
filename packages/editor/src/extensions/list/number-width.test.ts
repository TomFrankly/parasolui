/** The room for a numbered row's number: measured, followed, and there from the start on the next page. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { doc, editorWith, p } from '../../testing';

/** A ResizeObserver that reports what the test says, when it says. */
let report: ((widths: Record<string, number>) => void) | undefined;
class Sizes {
	seen: Element[] = [];
	constructor(private tell: (entries: { target: Element; contentRect: { width: number } }[]) => void) {}
	observe(el: Element) {
		this.seen.push(el);
		if (el.classList.contains('pm-sample')) report = (widths) => this.tell(this.seen.map((target) => ({ target, contentRect: { width: widths[target.className.split(' ')[1]] } })));
	}
	unobserve() {}
	disconnect() {}
}

const open = () => editorWith(doc(p('text')));
const widths = (host: HTMLElement) => [host.style.getPropertyValue('--pm-number'), host.style.getPropertyValue('--pm-digit')];

describe('the width of a page’s numbers', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('is measured, followed, and what the next page opens with', () => {
		vi.stubGlobal('ResizeObserver', Sizes);
		const first = open();
		const host = first.dom.parentElement!;
		expect(widths(host)).toEqual(['', '']);
		report!({ 'pm-number-sample': 21.5, 'pm-digit-sample': 9.25 });
		expect(widths(host)).toEqual(['21.5px', '9.25px']);
		report!({ 'pm-number-sample': 24, 'pm-digit-sample': 0 });
		expect(widths(host)).toEqual(['24px', '9.25px']);

		const next = open().dom.parentElement!;
		expect(widths(next)).toEqual(['24px', '9.25px']);
		// The same widths write nothing, so the page isn't restyled.
		const write = vi.spyOn(next.style, 'setProperty');
		report!({ 'pm-number-sample': 24, 'pm-digit-sample': 9.25 });
		expect(write).not.toHaveBeenCalled();
		report!({ 'pm-number-sample': 18, 'pm-digit-sample': 7 });
		expect(widths(next)).toEqual(['18px', '7px']);
		expect(widths(host)).toEqual(['24px', '9.25px']);
	});
});
