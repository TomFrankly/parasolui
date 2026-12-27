/**
 * The DockPanes in one flex row, laid out together: each pane joins its row's shared
 * state, which measures the row once and runs layoutDocks over every pane in it.
 */
import { untrack } from 'svelte'
import { layoutDocks, type DockWant } from './dockLayout'

let nextKey = 1
let nextStamp = 1
/** A key for a new pane in a row. */
export const dockKey = () => nextKey++
/** "Acted on now": the pane that gets this keeps its width while the others give way. */
export const dockStamp = () => nextStamp++

export class DockRow {
	width = $state(0)
	docks = $state<DockWant[]>([])
	layout = $derived(layoutDocks(this.width, this.docks))
	#ro: ResizeObserver
	#mo: MutationObserver | undefined
	#el: HTMLElement

	constructor(el: HTMLElement) {
		this.#el = el
		const read = () => (this.width = rowWidth(el))
		this.#ro = new ResizeObserver(read)
		this.#ro.observe(el)
		// The pane this row sits in was given a new width: known before it's drawn, so a pane opening
		// here in the same breath starts on the width the row is heading to, in step with it.
		const body = el.parentElement?.closest<HTMLElement>('.parasol-dock-body')
		if (body && typeof MutationObserver === 'function') {
			this.#mo = new MutationObserver(read)
			this.#mo.observe(body, { attributes: true, attributeFilter: ['data-dock-width'] })
		}
		read()
	}

	// Called from the panes' effects: what they write here mustn't become what those effects read.
	join(want: DockWant) {
		untrack(() => this.docks.push(want))
	}

	update(key: number, want: Omit<DockWant, 'key' | 'stamp'> & { stamp?: number }) {
		untrack(() => {
			const d = this.docks.find((x) => x.key === key)
			if (!d) return
			for (const [k, v] of Object.entries(want) as [keyof DockWant, never][]) if (v !== undefined && d[k] !== v) d[k] = v
		})
	}

	leave(key: number) {
		untrack(() => {
			this.docks = this.docks.filter((d) => d.key !== key)
			if (!this.docks.length) {
				this.#ro.disconnect()
				this.#mo?.disconnect()
				rows.delete(this.#el)
			}
		})
	}
}

/**
 * The row's width, or the width it's heading to when it sits in a DockPane whose own width is
 * easing (its body carries the width it will have, `data-dock-width`). Laid out against the width of the moment, a
 * pane opening in a row that grows to take it floated or stayed narrow until the row got there,
 * and what was beside it reflowed twice.
 */
export function rowWidth(el: HTMLElement): number {
	const now = el.clientWidth
	const body = el.parentElement?.closest<HTMLElement>('.parasol-dock-body')
	if (!body || !body.dataset.dockWidth) return now
	const drawn = body.offsetWidth
	const target = Number(body.dataset.dockWidth)
	if (!drawn || !Number.isFinite(target)) return now
	return Math.max(0, Math.round(now + target - drawn))
}

const rows = new WeakMap<HTMLElement, DockRow>()

/** The shared state of the row a pane sits in. */
export function dockRow(el: HTMLElement): DockRow {
	let row = rows.get(el)
	if (!row) rows.set(el, (row = new DockRow(el)))
	return row
}

/** How many panes are docked in each row now (DockPane's `data-docked`), and what watches for elements added beside them. */
const docked = new WeakMap<Element, { panes: number; watch?: MutationObserver }>()

/** Marks `el` while it's beside a docked pane: in a docked row, and no DockPane itself. */
function markBeside(el: Element): void {
	const beside = !!el.parentElement?.hasAttribute('data-parasol-dock-row') && !el.classList.contains('parasol-dock')
	if (el.hasAttribute('data-parasol-dock-beside') !== beside) el.toggleAttribute('data-parasol-dock-beside', beside)
}

/**
 * Marks `row` (a DockPane's parent) `data-parasol-dock-row` while a pane in it is docked: open,
 * neither floating nor filling the row, and each element beside its panes `data-parasol-dock-beside`.
 * look.css's Islands draws them as cards from those marks. Asked for by where they are
 * (`[data-parasol-dock-row] > :not(.parasol-dock)`, or `:has(> .parasol-dock…)`), Chromium has no
 * name to look for, and restyles everything under the row when a pane opens or closes.
 * Returns the undo, for an effect's cleanup.
 */
export function markDockRow(row: Element): () => void {
	let at = docked.get(row)
	if (!at) docked.set(row, (at = { panes: 0 }))
	const kept = at
	const read = (records: MutationRecord[]) => {
		// By `nodeType`: a pane may be drawn in another window, whose elements aren't this one's `Element`.
		for (const r of records) for (const el of [...r.addedNodes, ...r.removedNodes]) if (el.nodeType === 1) markBeside(el as Element)
	}
	if (!kept.panes++) {
		row.setAttribute('data-parasol-dock-row', '')
		for (const el of row.children) markBeside(el)
		// What an app adds to the row later: told before the next paint.
		if (typeof MutationObserver === 'function') {
			kept.watch = new MutationObserver(read)
			kept.watch.observe(row, { childList: true })
		}
	}
	return () => {
		if (--kept.panes) return
		const late = kept.watch?.takeRecords() ?? []
		kept.watch?.disconnect()
		row.removeAttribute('data-parasol-dock-row')
		read(late)
		for (const el of row.children) markBeside(el)
	}
}
