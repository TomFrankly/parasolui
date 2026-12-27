/**
 * The rows as they were at an undo step, in runs of rows that steps share: a step after one edit has
 * its run anew and the others are the last step's own. A list of every row for each of 200 steps came
 * to hundreds of megabytes over half a million rows, and going back compared them all.
 *
 * Raw rows only (sources/memory): a row never changes, another takes its place.
 */
import { changeBetween, runs, type Change } from '../core/changes'

type Row = { id: string }
type Run<R> = readonly R[]

/** Rows in a run. More make a list of runs shorter; fewer make a step's own run cheaper. */
const LONG = 1024

export class RowsThen<R extends Row> {
	private constructor(readonly runs: readonly Run<R>[], readonly length: number) {}

	static of<R extends Row>(rows: readonly R[]): RowsThen<R> {
		return new RowsThen(inRuns(rows), rows.length)
	}

	/** The rows after a change that left `after`: a run nothing went from or came into is the same one. */
	with({ gone, came }: Change, after: readonly R[]): RowsThen<R> {
		const out: Run<R>[] = []
		let g = 0
		let c = 0
		/** Where the run starts: before, and in `after`. */
		let from = 0
		let to = 0
		this.runs.forEach((run, k) => {
			const g0 = g
			while (g < gone.length && gone[g] < from + run.length) g++
			let end = to + run.length - (g - g0)
			const c0 = c
			// A row put in before one of the run's is in it; one after the last row of all is in the last run.
			while (c < came.length && (came[c] < end || (came[c] === end && k === this.runs.length - 1))) c++, end++
			if (g === g0 && c === c0) out.push(run)
			else add(out, after.slice(to, end))
			from += run.length
			to = end
		})
		if (to < after.length) add(out, after.slice(to))
		return new RowsThen(out, after.length)
	}

	/** The rows with some, by id, let go of: taken out, or `by` in their place. `done` is what each run became, for the other steps that share it. */
	without(ids: ReadonlySet<string>, done: Map<Run<R>, Run<R>>, by?: (id: string) => R): RowsThen<R> {
		const left = (run: Run<R>) => {
			let to = done.get(run)
			if (!to) done.set(run, (to = !run.some((r) => ids.has(r.id)) ? run : by ? run.map((r) => (ids.has(r.id) ? by(r.id) : r)) : run.filter((r) => !ids.has(r.id))))
			return to
		}
		const kept = this.runs.map(left)
		if (kept.every((run, k) => run === this.runs[k])) return this
		return new RowsThen(kept.filter((run) => run.length), kept.reduce((n, run) => n + run.length, 0))
	}

	/** Every row, in a list of its own. */
	list(): R[] {
		return ([] as R[]).concat(...this.runs)
	}
}

const inRuns = <R>(rows: readonly R[]): Run<R>[] => Array.from({ length: Math.ceil(rows.length / LONG) }, (_, k) => rows.slice(k * LONG, (k + 1) * LONG))
/** Adds rows as a run: split when it has grown long, joined to the one before when both are short (deletes would leave ever more runs). */
function add<R>(out: Run<R>[], rows: readonly R[]): void {
	if (!rows.length) return
	const last = out.at(-1)
	if (last && last.length + rows.length <= LONG / 2) out[out.length - 1] = last.concat(rows)
	else if (rows.length > 2 * LONG) out.push(...inRuns(rows))
	else out.push(rows)
}

/** A change, and the places after it of the rows that stayed but have another object: their values changed. */
export type RowsChange = Change & { other: readonly number[] }
const sameRow = (a: Row, b: Row) => a === b || a.id === b.id
/** What changed between two states, looking only into the runs they don't share. Null when it's too much to be worth telling. */
export function rowsBetween<R extends Row>(a: RowsThen<R>, b: RowsThen<R>): RowsChange | null {
	const gone: number[] = []
	const came: number[] = []
	const other: number[] = []
	const at = new Map(b.runs.map((run, j) => [run, j]))
	/** Which run, and the rows before it, in each. */
	let i = 0
	let j = 0
	let x = 0
	let y = 0
	const [m, n] = [a.runs.length, b.runs.length]
	while (i < m || j < n) {
		if (i < m && a.runs[i] === b.runs[j]) {
			x += a.runs[i].length
			y += b.runs[j].length
			i++
			j++
			continue
		}
		// Up to the next run they share.
		let i1 = i
		let j1 = n
		for (; i1 < m; i1++) {
			const k = at.get(a.runs[i1])
			if (k === undefined || k < j) continue
			j1 = k
			break
		}
		const before = ([] as R[]).concat(...a.runs.slice(i, i1))
		const after = ([] as R[]).concat(...b.runs.slice(j, j1))
		const c = changeBetween(before, after, sameRow)
		if (!c) return null
		for (const p of c.gone) gone.push(x + p)
		for (const p of c.came) came.push(y + p)
		runs(c, before.length, after.length, (from, to, k) => {
			for (let q = 0; q < k; q++) if (before[from + q] !== after[to + q]) other.push(y + to + q)
		})
		x += before.length
		y += after.length
		i = i1
		j = j1
	}
	return gone.length + came.length > Math.max(64, b.length / 4) ? null : { gone, came, other }
}
