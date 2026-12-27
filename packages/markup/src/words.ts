/**
 * The start of what an element says, as one line (each run of white space one space): at least its
 * first `n` characters, all of it when it says less. A big part of the page holds a book's worth of
 * words; its name or its quote needs the first few.
 */
export function startOfText(el: Element, n: number): string {
	const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_CDATA_SECTION);
	let out = '';
	for (let t = walker.nextNode(); t; t = walker.nextNode()) {
		out = (out + (t as Text).data).replace(/\s+/g, ' ').trimStart();
		if (out.length > n + 1) break;
	}
	return out.trimEnd();
}
