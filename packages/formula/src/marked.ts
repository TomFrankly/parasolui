/**
 * Cut and rearrange rich text without dropping marks.
 * Offsets are UTF-16 indexes into the joined run text, the same indexes
 * regex matchers report.
 */
import type { FormulaCallContext, FormulaTextRun, FormulaValue } from './types'

import { makeRichText, makeText, textRuns } from './values';

export function sliceRuns(
	runs: FormulaTextRun[],
	start: number,
	end: number,
): FormulaTextRun[] {
	if (end <= start) return [];
	const out: FormulaTextRun[] = [];
	let cursor = 0;
	for (const run of runs) {
		const runEnd = cursor + run.text.length;
		if (runEnd > start && cursor < end) {
			const from = Math.max(0, start - cursor);
			const to = Math.min(run.text.length, end - cursor);
			if (to > from) out.push({ ...run, text: run.text.slice(from, to) });
		}
		cursor = runEnd;
		if (cursor >= end) break;
	}
	return out;
}

export function markedText(
	runs: FormulaTextRun[],
	ctx?: FormulaCallContext,
): FormulaValue {
	return makeRichText(runs, ctx);
}

/** A text's graphemes: a list of them, or the text itself when each is one UTF-16 unit. */
export type Glyphs = string | string[]

/** UTF-16 offset of grapheme `index` in a text's graphemes. */
export function graphemeOffset(glyphs: Glyphs, index: number): number {
	if (typeof glyphs === 'string') return Math.ceil(Math.max(0, Math.min(index, glyphs.length))) || 0; // NaN is the start
	let offset = 0;
	const end = Math.max(0, Math.min(index, glyphs.length));
	for (let i = 0; i < end; i++) offset += glyphs[i].length;
	return offset;
}

export function markedGraphemeSlice(
	value: FormulaValue,
	glyphs: Glyphs,
	start: number,
	end: number | undefined,
	ctx?: FormulaCallContext,
): FormulaValue {
	const length = glyphs.length;
	const from = start < 0 ? Math.max(length + start, 0) : Math.min(start, length);
	const to =
		end == null ? length
		: end < 0 ? Math.max(length + end, 0)
		: Math.min(end, length);
	const runs = textRuns(value);
	if (to <= from) return makeText('', ctx);
	return makeRichText(
		sliceRuns(runs, graphemeOffset(glyphs, from), graphemeOffset(glyphs, to)),
		ctx,
	);
}

export function markedSubstring(
	value: FormulaValue,
	glyphs: Glyphs,
	start: number,
	end: number | undefined,
	ctx?: FormulaCallContext,
): FormulaValue {
	const length = glyphs.length;
	const from = Math.min(length, Math.max(0, start));
	const to = end == null ? length : Math.min(length, Math.max(0, end));
	const lo = Math.min(from, to);
	const hi = Math.max(from, to);
	return makeRichText(
		sliceRuns(textRuns(value), graphemeOffset(glyphs, lo), graphemeOffset(glyphs, hi)),
		ctx,
	);
}

export function markedAt(
	value: FormulaValue,
	glyphs: Glyphs,
	index: number,
	ctx?: FormulaCallContext,
): FormulaValue {
	const resolved = index < 0 ? glyphs.length + index : index;
	if (resolved < 0 || resolved >= glyphs.length) {
		return { type: 'empty' };
	}
	const start = graphemeOffset(glyphs, resolved);
	const glyph = glyphs[resolved];
	return makeRichText(
		sliceRuns(textRuns(value), start, start + glyph.length),
		ctx,
	);
}

export function mapMarkedGraphemes(
	value: FormulaValue,
	glyphs: Glyphs,
	map: (glyph: string, index: number) => string,
	ctx?: FormulaCallContext,
): FormulaValue {
	const runs = textRuns(value);
	const next: FormulaTextRun[] = [];
	/** The run a grapheme starts in, and where that run ends. */
	let at = 0;
	let runEnd = runs[0]?.text.length ?? 0;
	let offset = 0;
	for (let i = 0; i < glyphs.length; i++) {
		while (at < runs.length && runEnd <= offset) runEnd += runs[++at]?.text.length ?? 0;
		next.push({ ...(runs[at] ?? { text: '' }), text: map(glyphs[i], i) });
		offset += glyphs[i].length;
	}
	return makeRichText(next, ctx);
}

/** `mapMarkedGraphemes` for a change that gives the same whether it's made to a character or all the text. */
export function mapMarkedRuns(
	value: FormulaValue,
	map: (text: string) => string,
	ctx?: FormulaCallContext,
): FormulaValue {
	return makeRichText(textRuns(value).map((run) => ({ ...run, text: map(run.text) })), ctx);
}
