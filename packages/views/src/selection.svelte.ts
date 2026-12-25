/**
 * What's selected in a view, kept apart from how it's drawn so every kind of view shares it:
 *
 * - **Rows** (a table's row gutter, a gallery's cards): a set, with an anchor for Shift ranges and
 *   a drag that sweeps a run of rows.
 * - **A range of values** (a table only): a rectangle from an anchor to a focus, by row and field id
 *   so it survives a re-sort; the fill handle stretches it down (or up) its columns.
 * - **Editing**: the one value being typed into, if any.
 *
 * The order it walks comes from the view (`order()` and `cols()`), read when needed. Over a
 * positional source (a query far longer than what's held) the order is a RowOrder, not an array:
 * nothing here walks all of it, and select all means every row the query matches (`all`), less the
 * rows unticked since (`except`), as Gmail's and Notion's do.
 */
import { orderAt, orderSlice, type CellRef, type RowOrder } from './core/model'
import { isPendingRow, pendingRowAt } from './core/paged'
import { asGiven, asItWas, FEW_ASKED, isIn, placeIn as placeOfRow, placesIn, type Given } from './core/places'
import { changeSince, steadyVersion, type Change } from './core/changes'
import { untrack } from 'svelte'

/** Whether an order is a positional source's (core/paged positionalOrder): its rows aren't all held. */
const isPositionalOrder = (o: RowOrder) => (o as { positional?: boolean }).positional === true
/** Where a row is in an order, -1 when it isn't: looked up when the order is a view's own rows. */
const placeIn = (o: RowOrder, id: string): number => (Array.isArray(o) ? placeOfRow(o as string[], id) : o.indexOf(id))

/**
 * Selected rows that are a run of a view's order (select all, Shift, a drag down the gutter), less
 * some of them and with some more: whether a row is one is told from its place, without a set of
 * them all. It goes by the order as it was given: the list is anyone's to sort or change.
 */
type Run = { order: readonly string[]; given: Given; from: number; to: number; less: ReadonlySet<string>; more: ReadonlySet<string> }
const NONE: ReadonlySet<string> = new Set()
/** A run told of the order as it is now, a few rows on: the same rows, less those that left it. */
function moved(run: Run, order: readonly string[], given: Given, { gone, came }: Change): Run {
	const less = new Set(run.less)
	const more = new Set(run.more)
	/** The rows taken out that were selected: those put in elsewhere still are. */
	const picked = new Set<string>()
	for (const i of gone) {
		const id = run.given.at(i)
		if (more.delete(id) || (i >= run.from && i < run.to && !less.has(id))) picked.add(id)
		less.delete(id)
	}
	/** Where the first row that stayed, at `i` or after it, is now. */
	const after = (i: number) => {
		let k = i
		for (const g of gone) if (g < i) k--
		for (const c of came) if (c <= k) k++
		return k
	}
	const from = after(run.from)
	const to = after(run.to)
	for (const i of came) {
		const id = given.at(i)
		const inside = i >= from && i < to
		if (inside && !picked.has(id)) less.add(id)
		if (!inside && picked.has(id)) more.add(id)
	}
	return { order, given, from, to, less, more }
}

export type Rect = { r0: number; r1: number; c0: number; c1: number }

export class Selection {
	/**
	 * The selected rows. Replaced, never changed in place (`rows = [...]`): one signal for the list,
	 * not one per row, which select all over 10,000 rows made a cost on every read. While every row
	 * the query matches is selected (`all`), the rows held that are: what a command that needs ids
	 * can act on. Setting it ends `all`.
	 */
	get rows(): string[] {
		return this.all ? this.#heldPicked : this.#rows
	}
	set rows(v: string[]) {
		this.all = false
		// None, where none was: every arrow key over the values says so, and would mark each row drawn.
		if (v.length || untrack(() => this.#rows.length)) this.#rows = v
	}
	#rows = $state.raw<string[]>([])
	/** What the selected rows are a run of, when that's how they came. */
	#runs = new WeakMap<readonly string[], Run>()
	/** Selects rows known to be a run. */
	#take(rows: string[], run: Omit<Run, 'given'>) {
		const given = asGiven(run.order)
		if (given) this.#runs.set(rows, { ...run, given })
		this.rows = rows
	}
	/**
	 * Every row the query matches is selected, less `except` (select all over a positional order,
	 * whose rows aren't all held). Ends when the view's query changes (`key`), or a row is picked on
	 * its own.
	 */
	all = $state(false)
	/** Rows unticked while `all` is on. */
	except = $state.raw<ReadonlySet<string>>(new Set())
	#allFor = ''
	#heldPicked = $derived.by(() => (this.all ? (this.held?.() ?? []).filter((id) => !this.except.has(id)) : []))
	/** How many rows are selected: with `all`, every row the query matches less `except`. */
	get count(): number {
		return this.all ? Math.max(0, this.order().length - this.except.size) : this.#rows.length
	}
	/** Where a Shift-click or a drag over rows starts. */
	rowAnchor = $state<string | null>(null)
	anchor = $state<CellRef | null>(null)
	focus = $state<CellRef | null>(null)
	editing = $state<CellRef | null>(null)
	/** What an edit starts with when typing began it (the key pressed). */
	seed = $state<string | null>(null)

	constructor(
		private order: () => RowOrder,
		private cols: () => string[],
		/** The rows held, for a positional order (`rows` while `all` is on). */
		private held?: () => string[],
		/** What the view's query is: `all` ends when it changes. */
		private key?: () => string,
	) {}

	// --- rows

	/** `only` selects just this row; `toggle` adds or removes it (⌘); `extend` selects from the anchor to it (Shift). */
	pickRow(id: string, mode: 'only' | 'toggle' | 'extend' = 'only') {
		this.clearRange()
		if (mode === 'extend' && this.rowAnchor) {
			if (!this.#sweep(id, [])) this.rows = this.span(this.rowAnchor, id)
			return
		}
		if (mode === 'toggle' && this.all) {
			// Every matching row is selected: ticking one off keeps the rest (Gmail's).
			const next = new Set(this.except)
			if (!next.delete(id)) next.add(id)
			this.except = next
		} else if (mode === 'toggle') this.#toggle(id)
		else this.rows = [id]
		this.rowAnchor = id
	}

	#toggle(id: string): void {
		const rows = this.#rows
		const run = this.#runs.get(rows)
		if (!run) return void (this.rows = this.isRow(id) ? rows.filter((r) => r !== id) : [...rows, id])
		const on = this.isRow(id)
		const next = on ? rows.slice() : [...rows, id]
		// A run holds each row once.
		if (on) next.splice(next.indexOf(id), 1)
		const less = new Set(run.less)
		const more = new Set(run.more)
		const i = run.given.place(id)
		if (i >= run.from && i < run.to) on ? less.add(id) : less.delete(id)
		else if (!on) more.add(id)
		if (on) more.delete(id)
		this.#runs.set(next, { ...run, less, more })
		this.rows = next
	}

	/** A drag over the rows: selects from the anchor to the row under the pointer, plus `base` (rows ⌘ kept). */
	sweepRows(to: string, base: string[] = []) {
		if (!this.rowAnchor) return
		if (!this.#sweep(to, base)) this.rows = [...new Set([...base, ...this.span(this.rowAnchor, to)])]
	}
	/** Selects the run from the anchor to a row, and `base`; false when the view's order can't tell a run (or lacks an end). */
	#sweep(to: string, base: string[]): boolean {
		const order = this.order() as readonly string[]
		const place = Array.isArray(order) ? placesIn(order) : null
		if (!place) return false
		const a = place(this.rowAnchor!)
		const b = place(to)
		if (a < 0 || b < 0) return false
		const span = order.slice(Math.min(a, b), Math.max(a, b) + 1)
		const more = new Set(base)
		this.#take(more.size ? [...more, ...span.filter((id) => !more.has(id))] : span, { order, from: Math.min(a, b), to: Math.max(a, b) + 1, less: NONE, more })
		return true
	}

	/** The selected rows as a set, made once per change: `isRow` is asked for every row a layout draws or a bar counts. */
	#picked = $derived.by((): { has(id: string): boolean } => {
		const rows = this.#rows
		return this.#runs.has(rows) ? { has: (id) => this.#inRun(this.#runs.get(rows)!, id) } : new Set(rows)
	})
	#inRun({ given, from, to, less, more }: Run, id: string): boolean {
		if (more.has(id)) return true
		const i = given.place(id)
		return i >= from && i < to && !less.has(id)
	}
	isRow = (id: string) => (this.all ? !this.except.has(id) && !isPendingRow(id) : this.#picked.has(id))

	/**
	 * Selects every row: over a positional order, every row the query matches (`all`), not only those
	 * held; over rows filling in parts (core/paged comingOrder), the rows in so far.
	 */
	selectAllRows() {
		this.clearRange()
		const o = this.order()
		// Rows still to come to a source filling in parts: the rows in so far, as a list.
		const held = (o as { held?: readonly string[] }).held
		if (held) {
			this.rows = [...held]
			return
		}
		if (isPositionalOrder(o)) {
			this.#rows = []
			this.except = new Set()
			this.#allFor = this.key?.() ?? ''
			this.all = true
			return
		}
		const rows = [...(o as string[])]
		this.#take(rows, { order: o as string[], from: 0, to: rows.length, less: NONE, more: NONE })
	}

	/** The selected rows among `rows` (a view's, in its order), in that order. */
	among(rows: readonly string[]): string[] {
		const picked = this.rows
		if (!picked.length) return []
		const place = placesIn(rows)
		const run = this.all ? undefined : this.#runs.get(picked)
		/** Their places in `rows`, in order, each once. */
		const at = (ids: Iterable<string>) => [...new Set(Array.from(ids, place!))].filter((i) => i >= 0).sort((a, b) => a - b)
		if (place && run?.order === rows && asItWas(rows, run.given)) {
			const { from, to, less, more } = run
			const out: string[] = []
			const added = at(more)
			for (const i of added) if (i < from) out.push(rows[i])
			let next = from
			for (const i of [...at(less), to]) {
				if (i > next) for (const id of rows.slice(next, i)) out.push(id)
				next = i + 1
			}
			for (const i of added) if (i >= to) out.push(rows[i])
			return out
		}
		// Few of many: each one's place, rather than each row's asked.
		if (place && picked.length * 8 < rows.length) return at(picked).map((i) => rows[i])
		const has = this.all ? new Set(picked) : this.#picked
		return rows.filter((r) => has.has(r))
	}

	/** Where a row is in the view's order, -1 when it isn't (or isn't held). */
	placeOf(id: string): number {
		return placeIn(this.order(), id)
	}

	/** Rows between `a` and `b` in the view's order, both included (over a positional order, those held). */
	private span(a: string, b: string) {
		const o = this.order()
		const i = placeIn(o, a)
		const j = placeIn(o, b)
		if (i < 0 || j < 0) return [b]
		const out = orderSlice(o, Math.min(i, j), Math.max(i, j) + 1)
		return isPositionalOrder(o) ? out.filter((id) => !isPendingRow(id)) : out
	}

	// --- a range of values

	/** Selects one value; with `extend` (Shift) stretches the range from the anchor to it. */
	pick(cell: CellRef, extend = false) {
		this.editing = null
		this.rows = []
		if (extend && this.anchor) this.focus = cell
		else {
			this.anchor = cell
			this.focus = cell
		}
	}

	/** Where the range is, by position in the view's current order; null when nothing is or it's out of view. */
	get rect(): Rect | null {
		if (!this.anchor || !this.focus) return null
		// Any other order can change with nothing here told of it.
		const told = untrack(() => { const o = this.order(); return Array.isArray(o) && !!placesIn(o as string[]) })
		return told ? this.#rect : this.#measure()
	}
	/** Worked out once for all that ask, and the same object while the range is where it was. */
	#rect = $derived.by(() => {
		const r = this.#measure()
		const was = this.#rectWas
		return (this.#rectWas = r && was && r.r0 === was.r0 && r.r1 === was.r1 && r.c0 === was.c0 && r.c1 === was.c1 ? was : r)
	})
	#rectWas: Rect | null = null
	#measure(): Rect | null {
		if (!this.anchor || !this.focus) return null
		const o = this.order()
		const c = this.cols()
		const a = [placeIn(o, this.anchor.row), c.indexOf(this.anchor.field)]
		const b = [placeIn(o, this.focus.row), c.indexOf(this.focus.field)]
		if (a.some((x) => x < 0) || b.some((x) => x < 0)) return null
		return { r0: Math.min(a[0], b[0]), r1: Math.max(a[0], b[0]), c0: Math.min(a[1], b[1]), c1: Math.max(a[1], b[1]) }
	}

	/** The values in the range, row by row. */
	get cells(): CellRef[] {
		const r = this.rect
		if (!r) return []
		const o = this.order()
		const c = this.cols()
		const out: CellRef[] = []
		for (let i = r.r0; i <= r.r1; i++) {
			const row = o.at(i)!
			for (let j = r.c0; j <= r.c1; j++) out.push({ row, field: c[j] })
		}
		return out
	}

	/** The range's rows and fields, for copying it as a block. */
	get block(): { rows: string[]; fields: string[] } {
		const r = this.rect
		if (!r) return { rows: [], fields: [] }
		return { rows: orderSlice(this.order(), r.r0, r.r1 + 1), fields: this.cols().slice(r.c0, r.c1 + 1) }
	}

	get size() {
		const r = this.rect
		return r ? (r.r1 - r.r0 + 1) * (r.c1 - r.c0 + 1) : 0
	}

	inRange(row: string, field: string) {
		const r = this.rect
		if (!r) return false
		const i = this.placeOf(row)
		const j = this.cols().indexOf(field)
		return i >= r.r0 && i <= r.r1 && j >= r.c0 && j <= r.c1
	}

	isFocus = (row: string, field: string) => this.focus?.row === row && this.focus?.field === field

	/** The range when a fill-handle drag began: each stretch is measured from it. */
	#base: Rect | null = null

	/** Starts a fill-handle drag from the range as it is. */
	beginStretch() {
		this.#base = this.rect
	}

	/**
	 * The fill handle: stretches the range down (or up) its own columns to `row`. The columns stay;
	 * only the height changes, measured from the range the drag began with.
	 */
	stretchTo(row: string) {
		const r = this.#base ?? this.rect
		if (!r) return
		const o = this.order()
		const c = this.cols()
		const to = placeIn(o, row)
		if (to < 0) return
		const top = Math.min(r.r0, to)
		const bottom = Math.max(r.r1, to)
		// The anchor stays at the end the range grows away from.
		const down = to >= r.r0
		this.anchor = { row: o.at(down ? top : bottom)!, field: c[r.c0] }
		this.focus = { row: o.at(down ? bottom : top)!, field: c[r.c1] }
	}

	/** Ends a fill-handle drag: the rows it began with, and the rows it added above or below them. */
	endStretch(): { from: string[]; into: string[]; fields: string[]; up: boolean } | null {
		const base = this.#base
		this.#base = null
		const r = this.rect
		if (!base || !r) return null
		const o = this.order()
		const fields = this.cols().slice(base.c0, base.c1 + 1)
		const from = orderSlice(o, base.r0, base.r1 + 1)
		if (r.r1 > base.r1) return { from, into: orderSlice(o, base.r1 + 1, r.r1 + 1), fields, up: false }
		if (r.r0 < base.r0) return { from, into: orderSlice(o, r.r0, base.r0), fields, up: true }
		return null
	}

	/** Moves the focus by rows and columns; Shift (`extend`) stretches the range, otherwise it's one value again. */
	move(dr: number, dc: number, extend = false) {
		const o = this.order()
		const c = this.cols()
		if (!o.length || !c.length) return
		const from = this.focus ?? this.anchor ?? { row: o.at(0)!, field: c[0] }
		const i = Math.max(0, Math.min(o.length - 1, placeIn(o, from.row) + dr))
		const j = Math.max(0, Math.min(c.length - 1, c.indexOf(from.field) + dc))
		const to = { row: orderAt(o, i) ?? o.at(0)!, field: c[j] ?? c[0] }
		if (extend && this.anchor) this.focus = to
		else this.pick(to)
	}

	/** Moves to the first or last row (⌘↑ ⌘↓) or column (⌘← ⌘→, Home, End). */
	jump(edge: 'top' | 'bottom' | 'start' | 'end', extend = false) {
		const o = this.order()
		const c = this.cols()
		if (!o.length) return
		const from = this.focus ?? { row: o.at(0)!, field: c[0] }
		const to = { ...from }
		if (edge === 'top') to.row = o.at(0)!
		if (edge === 'bottom') to.row = o.at(o.length - 1)!
		if (edge === 'start') to.field = c[0]
		if (edge === 'end') to.field = c[c.length - 1]
		if (extend && this.anchor) this.focus = to
		else this.pick(to)
	}

	selectAll() {
		const o = this.order()
		const c = this.cols()
		if (!o.length || !c.length) return
		this.rows = []
		this.anchor = { row: o.at(0)!, field: c[0] }
		this.focus = { row: o.at(o.length - 1)!, field: c[c.length - 1] }
	}

	clearRange() {
		this.anchor = null
		this.focus = null
		this.editing = null
	}

	clear() {
		this.clearRange()
		this.rows = []
		this.except = new Set()
		this.rowAnchor = null
	}

	/** Starts typing into `cell`; a range it's in stays selected (the typing can go into all of it). */
	edit(cell: CellRef, seed: string | null = null) {
		if (!this.inRange(cell.row, cell.field)) this.pick(cell)
		else this.focus = cell
		this.seed = seed
		this.editing = cell
	}

	stopEditing() {
		this.editing = null
		this.seed = null
	}

	isEditing = (row: string, field: string) => this.editing?.row === row && this.editing?.field === field

	/** The selected rows as last pruned, and the order they were all in then, as it was given. */
	#pruned: { rows: readonly string[]; order: readonly string[]; given: Given } | null = null
	/** Drops the selected rows that aren't in the order any more. Of the rows that were all in it last time, only one that left it can be. */
	#pruneRows(order: readonly string[], has: (id: string) => boolean) {
		const rows = this.#rows
		const run = this.#runs.get(rows)
		const before = this.#pruned?.rows === rows ? this.#pruned : run && !run.more.size ? run : null
		// Nothing to look over again for a few rows, or an order its caller has changed since it was given.
		const now = rows.length > FEW_ASKED ? asGiven(order) : null
		const given = now && asItWas(order, now) ? now : null
		if (!given || before?.order !== order || (run && run.order !== order)) {
			const [from, to] = [before && steadyVersion(before.order), steadyVersion(order)]
			const change = given && from && to ? changeSince(from, to) : null
			const gone = change?.gone.map(before!.given.at)
			if (gone ? gone.some((id) => !has(id) && this.isRow(id)) : rows.some((r) => !has(r))) this.#rows = rows.filter(has)
			if (run && change && run.order === before!.order) this.#runs.set(this.#rows, moved(run, order, given!, change))
		}
		this.#pruned = given ? { rows: this.#rows, order, given } : null
	}

	/**
	 * Drops what's no longer in the view (after a filter or a delete). Over a positional order, what
	 * isn't held (each selected row asked, never the whole order); a stand-in the range was on
	 * becomes its row once that comes, and `all` ends when the query changes.
	 */
	prune() {
		const order = this.order()
		const c = new Set(this.cols())
		if (isPositionalOrder(order)) {
			if (this.all && (this.key?.() ?? '') !== this.#allFor) this.clear()
			const held = (id: string) => order.indexOf(id) >= 0
			if (this.#rows.some((r) => !held(r))) this.#rows = this.#rows.filter(held)
			// A stand-in whose row has come: the range moves onto the row.
			const real = (x: CellRef | null) => {
				const p = x ? pendingRowAt(x.row) : -1
				const id = p >= 0 ? order.at(p) : undefined
				return x && id && !isPendingRow(id) ? { ...x, row: id } : x
			}
			const a = real(this.anchor)
			const f = real(this.focus)
			if (a !== this.anchor) this.anchor = a
			if (f !== this.focus) this.focus = f
			const gone = (x: CellRef | null) => !!x && (!held(x.row) || !c.has(x.field))
			if (gone(this.anchor) || gone(this.focus)) this.clearRange()
			return
		}
		const rows = order as string[]
		const asked = this.#rows.length + (this.anchor ? 1 : 0) + (this.focus ? 1 : 0)
		if (!asked) return
		const has = isIn(rows, asked)
		this.#pruneRows(rows, has)
		const gone = (x: CellRef | null) => !!x && (!has(x.row) || !c.has(x.field))
		if (gone(this.anchor) || gone(this.focus)) this.clearRange()
	}
}
