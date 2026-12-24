/**
 * Many small changes as one step: a mark or an attribute on every block of a long selection, ids for
 * a thousand pasted blocks. Each of ProseMirror's steps makes the page's list of blocks again and
 * checks all of it, and the transaction keeps each page in between, so a step for every block costs
 * the page's length squared, in time and in memory, and as much again to undo. `Together` goes
 * through the page once, whatever the number of changes in it.
 *
 * The changes in it are ProseMirror's own steps, each for the page before any of them, and only ones
 * that move nothing (marks and attributes: their step maps are empty). So the page they make, how
 * positions map and what undo gives back are the same as when they run one after another; each runs
 * on a page of just the blocks it's about.
 */
import { Fragment, type Mark, type MarkType, type Node, type Schema } from 'prosemirror-model';
import { AttrStep, Step, StepMap, StepResult, Transform, type Mappable } from 'prosemirror-transform';
import { childIndexAt, startsOf } from './blocks';

/** Fewer steps than this are taken as they are. */
export const FEW = 16;

/** The steps in a step that holds others (this one, and ProseMirror's own for the marks an undo gives back), or the step itself. */
export function changesIn(step: Step): readonly Step[] {
	const { steps } = step as { steps?: readonly Step[] };
	return Array.isArray(steps) ? steps.flatMap(changesIn) : [step];
}

/** The place an attribute's or a mark's step names, or null for one that names none (the document's own attributes). */
export function placeOf(step: Step): { from: number; to: number } | null {
	const s = step as { from?: number; to?: number; pos?: number };
	if (typeof s.from === 'number' && typeof s.to === 'number') return { from: s.from, to: s.to };
	return typeof s.pos === 'number' ? { from: s.pos, to: s.pos + 1 } : null;
}

/** A run of the page's blocks, and the steps about it, in order. */
type Run = { first: number; last: number; steps: Step[] };

/** The steps by the blocks they're about, in the page's order: those whose blocks overlap are one run. */
function runsOf(doc: Node, steps: readonly Step[]): Run[] {
	const about = steps.map((step) => {
		const { from, to } = placeOf(step)!;
		const first = childIndexAt(doc, from);
		return { step, first, last: Math.max(first, childIndexAt(doc, to - 1)) };
	});
	const out: Run[] = [];
	for (const { first, last } of [...about].sort((a, b) => a.first - b.first)) {
		const run = out[out.length - 1];
		if (run && first <= run.last) run.last = Math.max(run.last, last);
		else out.push({ first, last, steps: [] });
	}
	const byBlock = new Map(out.flatMap((run) => Array.from({ length: run.last - run.first + 1 }, (_, i) => [run.first + i, run] as const)));
	for (const { step, first } of about) byBlock.get(first)!.steps.push(step);
	return out;
}

/** Runs the steps on the page `doc`, telling `took` each one that could, and the page before it. Null when none could. */
function take(doc: Node, steps: readonly Step[], took?: (step: Step, before: Node, start: number) => void): Node | null {
	const starts = startsOf(doc);
	const blocks: Node[] = [];
	let any = false;
	for (const run of runsOf(doc, steps)) {
		while (blocks.length < Math.min(run.first, doc.childCount)) blocks.push(doc.child(blocks.length));
		if (run.last >= doc.childCount) break;
		const start = starts[run.first];
		const there = StepMap.offset(-start);
		let part = doc.copy(Fragment.fromArray(Array.from({ length: run.last - run.first + 1 }, (_, i) => doc.child(run.first + i))));
		for (const step of run.steps) {
			const here = step.map(there);
			// A place an undo comes back to can be gone by then: that change is left out, as it is on its own.
			const next = here?.apply(part).doc;
			if (!next) continue;
			took?.(here, part, start);
			part = next;
			any = true;
		}
		part.forEach((block) => blocks.push(block));
	}
	while (blocks.length < doc.childCount) blocks.push(doc.child(blocks.length));
	return any ? doc.type.create(doc.attrs, blocks, doc.marks) : null;
}

/** The steps in it, each for the page before any of them. Make one with `stepTogether`. */
export class Together extends Step {
	constructor(readonly steps: readonly Step[]) {
		super();
	}

	apply(doc: Node): StepResult {
		const next = take(doc, this.steps);
		return next ? StepResult.ok(next) : StepResult.fail('No change in this step has a place on the page');
	}

	invert(doc: Node): Step {
		const back: Step[] = [];
		take(doc, this.steps, (step, before, start) => {
			for (const undo of [...changesIn(step.invert(before))].reverse()) back.push(undo.map(StepMap.offset(start))!);
		});
		return new Together(back.reverse());
	}

	map(mapping: Mappable): Step | null {
		const steps = this.steps.map((step) => step.map(mapping)).filter((step) => step !== null);
		return steps.length ? new Together(steps) : null;
	}

	toJSON(): unknown {
		return { stepType: 'together', steps: this.steps.map((step) => step.toJSON()) };
	}

	static fromJSON(schema: Schema, json: { steps: unknown[] }): Together {
		return new Together(json.steps.map((step) => Step.fromJSON(schema, step)));
	}
}

try {
	Step.jsonID('together', Together);
} catch {
	// A second copy of the editor on the page: the first one's reads its steps.
}

/**
 * Adds steps that move nothing (marks, attributes), each for `tr.doc` as it is now: one by one, or as
 * one when they're about many blocks (a single step over all of them is undone by one for each).
 */
export function stepTogether<T extends Transform>(tr: T, steps: readonly Step[]): T {
	const many = steps.length > FEW || steps.some((step) => {
		const { from, to } = placeOf(step)!;
		return childIndexAt(tr.doc, to) - childIndexAt(tr.doc, from) > FEW;
	});
	if (many) tr.step(new Together(steps));
	else for (const step of steps) tr.step(step);
	return tr;
}

/** `tr.setNodeAttribute` for many blocks. */
export const setAttributes = <T extends Transform>(tr: T, name: string, values: readonly { pos: number; value: unknown }[]): T =>
	stepTogether(tr, values.map(({ pos, value }) => new AttrStep(pos, name, value)));

/** Collects ProseMirror's steps for a mark: it works them all out before it takes the first. */
class Listed extends Transform {
	readonly list: Step[] = [];
	step(step: Step): this {
		this.list.push(step);
		return this;
	}
}

/** `tr.addMark`, for a selection as long as the page. */
export const addMark = <T extends Transform>(tr: T, from: number, to: number, mark: Mark): T => stepTogether(tr, new Listed(tr.doc).addMark(from, to, mark).list);

/** `tr.removeMark`, for a selection as long as the page. */
export const removeMark = <T extends Transform>(tr: T, from: number, to: number, mark?: Mark | MarkType | null): T => stepTogether(tr, new Listed(tr.doc).removeMark(from, to, mark).list);
