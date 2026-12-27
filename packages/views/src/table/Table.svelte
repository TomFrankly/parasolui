<!--
  The table view. Rows are the source's rows (in groups when the view groups), columns the shown
  fields; frozen columns and the row gutter stay put when it scrolls sideways, the header and the
  summaries when it scrolls down.

  Selecting: click a value (Shift-click or drag for a range; the handle at its corner stretches it
  down its columns, ⌥ on release copies the top value down), or press and drag down the row gutter
  for rows. Keys are in ./keys.ts. Typing, Enter or a double-click edits; with a range selected,
  what's typed goes into all of it.

  The table is one tab stop (an ARIA grid); the selection lives in the view model.
-->
<script lang="ts">
	import NoMatches from '../parts/NoMatches.svelte'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { openLightbox } from '@parasolui/ui/lightbox'
	import { Button } from '@parasolui/ui/button'
	import { Skeleton, shellTooltip, markScrolls } from '@parasolui/ui/desktop'
	import SyncMark from '../parts/SyncMark.svelte'
	import { isOverride, type Field } from '../core/model'
	import { copyValueText, writable } from '../core/commands'
	import { CELLS_TYPE } from '../core/cells'
	import { CopyButton } from '@parasolui/ui/copy-button'
	import { kitHost } from '@parasolui/ui/host'
	import { moveFieldBefore, openTip, setWidth, rowHeightOf, rowStyleOf, showsLines, wraps } from '../core/view'
	import type { ViewModel } from '../view-model.svelte'
	import CellEditor from '../parts/CellEditor.svelte'
	import { passedByEditor } from '../parts/edit-keys'
	import CellValue from '../parts/CellValue.svelte'
	import RowIcon from '../parts/RowIcon.svelte'
	import { GroupHeader, type Hue } from '@parasolui/ui/group-header'
	import { quietIcon } from '../parts/button-looks'
	import HeaderCell from './HeaderCell.svelte'
	import RowGutter from './RowGutter.svelte'
	import BulkEditor from '../parts/BulkEditor.svelte'
	import { marquee } from '../parts/marquee'
	import SummaryCell from './SummaryCell.svelte'
	import { dragFrom, dropIndex, holdsTouch } from '@parasolui/ui/drag'
	import { cellAt, rowAt } from './drag'
	import { tableKey } from './keys'
	import { liftGhost } from '../parts/ghost'
	import { isRowMenuKey, pickedInOrder, tapOrHold } from '../parts/items'
	type Ghost = ReturnType<typeof liftGhost>
	import { paneEasing } from '@parasolui/ui/motion'
	import { BARE_GUTTER, columns, GUTTER, OPEN_FULL_MIN, tableWidth, template, type Column } from './layout'
	/** A column as its cells draw it: worked out once a column, not once a cell. */
	type Shape = Pick<Column, 'field' | 'frozen' | 'lastFrozen'> & { wrap: boolean; end: boolean }
	import { RowWindow, searchScrollsToTop, type Positional } from '@parasolui/ui/list'
	import { holdTopWhileFilling, windowWhileFilling } from '../parts/hold-top.svelte'
	import { comingBack, keepPlace } from '../parts/view-place.svelte'
	import { isPaged } from '../sources/paged.svelte'
	import ScrollPopout from '../parts/ScrollPopout.svelte'
	import { drawnIn, stuckGroup } from '../parts/stuck-group'
	import { onceRows } from '../core/once-rows'
	import { flushSync, untrack } from 'svelte'
	import { placeOf as placeOfRow, rowCount, type RowGroup } from '../core/query'
	import LoadMore from '../parts/LoadMore.svelte'
	import { GroupedOrder } from '../parts/grouped-order'
	import { layoutMotion } from '../parts/reorder.svelte'
	import { searchMissed } from '../parts/no-matches'

	let { vm }: { vm: ViewModel } = $props()

	let root = $state<HTMLDivElement>()
	// Kept drawn behind its side peek's list (ViewConfig.sidePeek), so it comes back as it was: the
	// list is the view's root and keys meanwhile.
	const behind = $derived(vm.layout !== vm.view.kind)
	// Rows slide when the view re-sorts, filters or groups (no first-render cascade in a table).
	layoutMotion(() => vm, () => root, { stagger: false })
	// Where focus goes back to after a menu or the bulk bar acts (vm.refocus).
	$effect(() => {
		// The cleanup clears this model, not the next one the prop already gives.
		const m = vm
		if (behind) return
		vm.root = root ?? null
		// Its keys, for a key pressed while focus was nowhere (ViewHost hands it here).
		const keys = (e: KeyboardEvent) => (onkeydown(e), e.defaultPrevented)
		vm.keys = keys
		return () => {
			if (m.root === root) m.root = null
			if (m.keys === keys) m.keys = null
		}
	})
	let scroller = $state<HTMLDivElement>()
	/** Scrolled sideways: the frozen columns' edge casts its shade over the values under it. */
	let scrolledX = $state(false)
	// The columns fill the width there is, so a wide pane isn't half blank (design rule 78).
	// While a pane beside it eases its width, the columns keep theirs and fit once it's done: fitting
	// every frame lays out every row each frame, and the open stutters (rule 12).
	// A row open in the side peek doesn't narrow them either: they keep the widths they had and the
	// table scrolls sideways in the narrower pane, as Notion's does. Narrowed, a long title wrapped
	// onto more lines and the rows above the open one grew, moving it. Closing the
	// peek gives the room back as it was. An app that shows rows in a pane of its own (`rowIn="app"`)
	// says so with ViewHost's `beside`: the same hold.
	let room = $state(0)
	let measured = $state(0)
	$effect(() => {
		if (!scroller) return
		const el = scroller
		const ro = new ResizeObserver(() => {
			measured = el.clientWidth
			// Here rather than in the effect below, which finds nothing left to do: a value set in an
			// effect has Svelte run every block of every row under it, changed or not.
			if (!paneEasing.on || !room) fitTo(measured)
		})
		ro.observe(el)
		return () => ro.disconnect()
	})
	$effect(() => {
		const w = measured
		if (paneEasing.on && room) return
		untrack(() => fitTo(w))
	})
	function fitTo(w: number) {
		const peeking = (!!vm.opened && vm.openAs === 'side' && vm.rowIn === 'pane') || (vm.rowIn === 'app' && vm.beside)
		room = peeking && room ? Math.max(room, w) : w
	}
	/** The row gutter holds the row numbers or the checkboxes (ViewHost's `rowNumbers`, `checkboxes`); with neither it's a bare margin (a read-only table's). */
	const gutterOn = $derived(vm.rowNumbers || vm.checkboxes)
	const gutter = $derived(gutterOn ? GUTTER : BARE_GUTTER)
	const cols = $derived(columns(vm.view, vm.fields, room, gutter))
	// What the cells and the calculations row draw from: the same objects while only the widths
	// change, so a pane easing open beside the table (a new `room` every frame) moves the grid's
	// template and the frozen edges, and doesn't draw every cell again (it did: six times an open).
	let shapes = new Map<string, Shape>()
	let shapeWas: Shape[] = []
	const shape = $derived.by(() => {
		const next = new Map<string, Shape>()
		const out = cols.map((c) => {
			const was = shapes.get(c.field.id)
			const wrap = wraps(vm.view, c.field)
			const end = vm.endAligned(c.field)
			const s = was && was.field === c.field && was.frozen === c.frozen && was.lastFrozen === c.lastFrozen && was.wrap === wrap && was.end === end ? was : { field: c.field, frozen: c.frozen, lastFrozen: c.lastFrozen, wrap, end }
			next.set(c.field.id, s)
			return s
		})
		shapes = next
		if (out.length === shapeWas.length && out.every((s, i) => s === shapeWas[i])) return shapeWas
		return (shapeWas = out)
	})
	const lefts = $derived(cols.map((c) => c.left))
	const tpl = $derived(template(cols, gutter))
	/**
	 * The columns when one's edge was taken, while it's dragged: then the rows drawn carry the columns
	 * themselves (`rowTpl`) and the variable waits. Everything in a row inherits the variable, so
	 * moving it with the pointer had the browser style every value again on each move, not the rows.
	 */
	let sizing = $state<string | null>(null)
	const rowTpl = $derived(sizing === null ? undefined : tpl)
	const width = $derived(tableWidth(cols, gutter))
	// The title's Open button is its icon alone in a narrow title column (a phone), so it doesn't
	// cover the start of the title and the sub-items arrow beside it; its tooltip still says Open.
	const openIconOnly = $derived((cols.find((c) => c.field.primary)?.width ?? Infinity) < OPEN_FULL_MIN)
	const frozenWidth = $derived(cols.filter((c) => c.frozen).reduce((a, c) => a + c.width, gutter))
	/**
	 * Over a positional source (a paged or query source, far longer than what it holds) the table
	 * works from the count and the rows held: items, positions and the window cost what's drawn,
	 * never the whole query (DataSource's `total`, `rowAt`, `positionOf`). Fixed for the view model.
	 */
	const positional = $derived(vm.positional)
	/** Grouped and drawn by place, as rows come in parts (ViewModel.fills): headings and rows placed from the groups. */
	const placed = $derived(positional && vm.result.groups ? new GroupedOrder(vm.result.groups) : null)
	const placeIn = $derived(positional ? null : placeOfRow(vm.rows))
	/** A row's place in the view (its aria-rowindex, number and place in a range). */
	const indexOf = (id: string) => (placeIn ? placeIn(id) : vm.order.indexOf(id))
	const colIndex = $derived(new Map(vm.fieldIds.map((f, i) => [f, i])))
	/** What the rows show of the selected range, the selected value and the one in edit. */
	type Marks = { r0: number; r1: number; c0: number; c1: number; focusRow: string | null; focusField: string | null; editRow: string | null; editField: string | null }
	let marksWas: Marks | null = null
	/**
	 * All of it in one, the same object while it says the same, and null with nothing selected. Each
	 * thing the rows read of the selection on its own is a way for a change to reach every drawn
	 * value, and Svelte goes down each: read as eight, an undo with a value selected cost twice as much.
	 */
	const marks = $derived.by((): Marks | null => {
		const { rect, focus, editing } = vm.sel
		if (!rect && !focus && !editing) return (marksWas = null)
		const now: Marks = { r0: rect?.r0 ?? -1, r1: rect?.r1 ?? -1, c0: rect?.c0 ?? -1, c1: rect?.c1 ?? -1, focusRow: focus?.row ?? null, focusField: focus?.field ?? null, editRow: editing?.row ?? null, editField: editing?.field ?? null }
		const was = marksWas
		if (was && (Object.keys(now) as (keyof Marks)[]).every((k) => was[k] === now[k])) return was
		return (marksWas = now)
	})
	const editRow = $derived(vm.sel.editing?.row ?? null)
	/** Any row selected: with none (every arrow key sets a new empty list), no row asks. */
	const anyRow = $derived(vm.sel.count > 0 || vm.sel.all)

	const hiddenSet = $derived(new Set(vm.view.hiddenRows))
	/** The fill handle only shows where values can be written. */
	const canFill = $derived(!!vm.source.can.edit)
	const rowH = $derived(rowHeightOf(vm.view))
	/** The root font size, px, as the table opens: a heading's text grows with it, so its line does. */
	const rem = (typeof document !== 'undefined' && parseFloat(getComputedStyle(document.documentElement).fontSize)) || 16
	/** A group heading's and a Load more line's heights, px: the CSS draws them this tall (--grouph, --moreh), as rows are --rowh and their rule. */
	// Under a finger they are taller, to hold its 44px buttons.
	const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
	const GROUP_H = Math.round((touch ? 3 : 2.5) * rem)
	const MORE_H = Math.round((touch ? 2.75 : 2.125) * rem)
	// For every row's gutter (RowGutter), worked out once: sorted rows have no grip; a property that
	// numbers the rows (Field.numbersRows) stands in for the gutter's numbers.
	const noGrip = $derived(vm.view.sorts.length > 0 && !vm.canDragRows)
	const numbered = $derived(vm.fields.some((f) => f.numbersRows))

	const striped = $derived(rowStyleOf(vm.view) === 'stripes')
	/** The rows Alternating colors tints: every other one as drawn, so group headings, a collapsed group's rows and the summary row don't count. */
	const odd = $derived.by(() => {
		// A row that shows once has its place among the rows drawn; only one that can show twice is counted by its showings.
		if (!striped || positional || !vm.result.groups || onceRows.has(vm.result.rows)) return null
		const out = new Set<string>()
		let n = 0
		for (const it of items) if (it.kind === 'row' && n++ % 2) out.add(it.key)
		return out
	})
	const isOdd = (key: string, i: number) => striped && (odd ? odd.has(key) : i % 2 === 1)

	/** The key of the Load more line after an ungrouped view's rows. */
	const MORE = 'm\u0000'
	/** The body in order: group headers and the rows under them (a row in two groups shows twice). */
	type Item = { key: string; kind: 'group'; g: RowGroup } | { key: string; kind: 'row'; id: string; gkey: string } | { key: string; kind: 'more'; group?: string }
	/** The items one by one, for groups that can show a row twice; any other table's are worked out by place (`byPlace`). */
	const items = $derived.by((): Item[] => {
		const out: Item[] = []
		// A row's key is its id (headers and Load more carry a NUL, which ids don't): a key built by
		// joining strings costs Chrome a fresh hash on its first Map lookup, about 1 s for 387k rows,
		// where an id was hashed when the source indexed it. Only a row's second showing (in a second
		// group) gets a joined key.
		const seen = new Set<string>()
		for (const g of vm.result.groups ?? []) {
			out.push({ key: `g\u0000${g.key}`, kind: 'group', g })
			if (g.collapsed) continue
			for (const id of g.rows) {
				const again = seen.size === seen.add(id).size
				out.push({ key: again ? `${g.key}\u0000${id}` : id, kind: 'row', id, gkey: g.key })
			}
			if (g.more) out.push({ key: `m\u0000${g.key}`, kind: 'more', group: g.key })
		}
		return out
	})
	/** Only the rows near the screen are drawn (design rule 86); the one being typed into always is. */
	/** A positional table's drawn items, by id: the same object while its row is drawn, so it isn't drawn again. */
	let made = new Map<string, Item>()
	function itemAt(i: number): Item {
		if (placed) {
			const { k, j } = placed.at(i)
			const g = placed.groups[k]
			if (j < 0) {
				// A heading carries its group as it is now (its count).
				const key = `g\u0000${g.key}`
				const was = made.get(key)
				if (was?.kind === 'group' && was.g === g) return was
				return remember(key, { key, kind: 'group', g })
			}
			const id = g.rows[j]
			const key = placedKey(g.key, id)
			return made.get(key) ?? remember(key, { key, kind: 'row', id, gkey: g.key })
		}
		const id = vm.order.at(i)!
		return made.get(id) ?? remember(id, { key: id, kind: 'row', id, gkey: '' })
	}
	function remember(key: string, it: Item): Item {
		// Only ever the rows drawn lately: start again well before it could grow with the query.
		if (made.size > 4000) made = new Map()
		made.set(key, it)
		return it
	}
	/** A row's key when drawn by place in a group: the group's and its own, as a row can show in two groups. */
	const placedKey = (group: string, id: string) => `r\u0000${group}\u0000${id}`
	/** Where an item is by its key, drawn by place. */
	function placeOf(key: string): number {
		if (!placed) return vm.order.indexOf(key)
		const [a, b, c] = key.split('\u0000')
		const k = placed.group(b ?? '')
		if (k < 0) return -1
		if (c !== undefined && a === 'r') return placed.rowIn(k, c)
		return a === 'g' && c === undefined ? placed.head(k) : -1
	}
	/** The key a row is drawn by, drawn by place: in the first group that shows it. */
	function keyOfRow(id: string): string {
		if (!placed) return id
		const k = placed.firstGroupOf(id)
		return k < 0 ? id : placedKey(placed.groups[k].key, id)
	}
	/** The keys a listed row is drawn by: its id where it first shows, then one for each other group with it. */
	const keysOfRow = (id: string): string[] => [id, ...(vm.result.groups ?? []).map((g) => `${g.key}\u0000${id}`)].filter((k) => win.keyIndex(k) >= 0)
	/** The key a row shows by first, undefined when it isn't listed (its groups are folded). */
	const shownKey = (id: string): string | undefined => ((positional ? vm.order.indexOf(id) : win.keyIndex(id)) >= 0 ? (positional ? keyOfRow(id) : id) : undefined)
	/**
	 * The table by place, so a row added costs the rows drawn and not every row: null where a row can
	 * show twice, as the key it then has depends on the rows above it. A row's key is its id.
	 */
	const byPlace = $derived.by((): Positional<Item> | null => {
		const { groups, more, rows } = vm.result
		if (!placeIn || (groups && !onceRows.has(rows))) return null
		const estimate = rowH + 1
		if (!groups)
			// The view's load limit keeps rows back: Load more, where the rows end (ViewConfig.loadLimit).
			return {
				count: rows.length + (more ? 1 : 0),
				at: (i) => (i < rows.length ? { key: rows[i], kind: 'row', id: rows[i], gkey: '' } : { key: MORE, kind: 'more' }),
				indexOf: (key) => (key === MORE ? (more ? rows.length : -1) : placeIn(key)),
				estimate,
				odd: more ? [[rows.length, MORE_H]] : [],
			}
		const order = new GroupedOrder(groups, (g) => (!g.collapsed && g.more ? 1 : 0))
		return {
			count: order.count,
			at(i) {
				const { k, j } = order.at(i)
				const g = groups[k]
				if (j < 0) return { key: `g\u0000${g.key}`, kind: 'group', g }
				if (j >= g.rows.length) return { key: `m\u0000${g.key}`, kind: 'more', group: g.key }
				return { key: g.rows[j], kind: 'row', id: g.rows[j], gkey: g.key }
			},
			indexOf(key) {
				const line = key.startsWith('m\u0000')
				if (!line && !key.startsWith('g\u0000')) {
					const p = placeIn(key)
					return p < 0 ? -1 : order.row(p)
				}
				const k = order.group(key.slice(2))
				if (k < 0 || !line) return k < 0 ? -1 : order.head(k)
				return order.after(groups[k]) ? order.head(k) + 1 + groups[k].rows.length : -1
			},
			estimate,
			odd: order.odd(GROUP_H, () => MORE_H),
		}
	})
	// Each part would otherwise draw and repaint every row of a short layout (a search's first matches).
	const whileFilling = windowWhileFilling(() => vm, () => win)
	const win = new RowWindow(
		() => items,
		(it) => (it.kind === 'row' ? rowH + 1 : it.kind === 'more' ? MORE_H : GROUP_H),
		{
			// With no wrapped column every item is exactly as tall as counted: nothing to measure.
			fixed: () => !shape.some((c) => c.wrap),
			pins: () => (editRow === null ? [] : positional ? [keyOfRow(editRow)] : keysOfRow(editRow)),
			whole: () => byPlace,
			positional: () => (positional ? { count: placed ? placed.count : vm.order.length, at: itemAt, indexOf: placeOf, estimate: rowH + 1, odd: placed?.odd(GROUP_H, () => MORE_H) } : null),
			anchor: true,
			windowed: whileFilling.windowed,
			overscanNow: whileFilling.overscan,
		},
	)
	// Everything above the body (the header) stays stuck over the top of the screen.
	holdTopWhileFilling(() => vm, win, () => win.origin)
	const place = keepPlace(() => vm, 'table', () => ({ win, keys: (id, group) => (id ? [placedKey(group, id), `${group}\u0000${id}`, id, keyOfRow(id)] : [`g\u0000${group}`]), heads: '[data-group-head]', under: () => headRow?.offsetHeight ?? 0 }))
	/**
	 * With fixed heights the drawn rows' edges are known, so they hold still (sticky) once a scroll
	 * has moved them HOLD_SLACK past where they were drawn, until the frame that draws the rows for
	 * the new place: a scroll faster than the page draws shows the last rows drawn, never the gap
	 * past them, as the browser paints only a little past the screen ahead of time.
	 */
	const HOLD_SLACK = 150
	const hold = $derived.by(() => {
		if (!win.fixed || !win.on) return null
		const top = win.origin + win.range.top - win.scrollTop
		const bottom = win.scrollTop + win.viewH - (win.origin + win.drawnHeight - win.range.bottom)
		return { top: top - HOLD_SLACK, bottom: bottom - HOLD_SLACK }
	})
	/**
	 * Rows a scroll brings into view in bulk (a fast scroll, a jump of the thumb), over any source,
	 * are drawn full a few at a time, nearest the screen first: the rest show their values as plain
	 * text (`light`) for the frames until their turn. Over a positional source, so are rows arriving
	 * without a scroll (a window coming in, a new sort). Each frame draws as many full rows as fit in
	 * FULL_MS, from what the last batch cost, so a frame never waits for 60 rows of chips and
	 * buttons; while a scroll brings in a row or two a frame, they're drawn full at once. A row with
	 * the focus, being typed into or open is always full.
	 */
	const FULL_MS = 5
	let fullTick = $state(0)
	let fullNow = new Set<string>()
	// The first batch is one row: the full row's code runs for the first time, and costs the most.
	let perRow = FULL_MS
	let fullFrame = 0
	let fullSeen = 0
	let fullTop = untrack(() => win.scrollTop)
	let fullLeft = false
	/** Light rows left light for now, more than a screen away with every row drawn. */
	let fullFar = 0
	const full = $derived.by((): Set<string> | null => {
		// Every row is drawn already (no window): a scroll brings none in.
		if (!positional && !win.on) return null
		const { start: first, end } = win.near
		const keep = new Set<string>()
		const must = new Set([vm.sel.focus?.row, vm.sel.editing?.row, vm.opened])
		const want: { id: string; d: number }[] = []
		const top = win.scrollTop
		// The list got shorter than where it was scrolled to (a filter): the browser moved it, no one scrolled.
		const clamped = top < fullTop && fullTop > win.origin + win.drawnHeight - win.viewH
		// Any source fills in what a scroll brought in a batch at a time, till none is left light.
		const filling = (top !== fullTop && !clamped) || fullLeft
		fullTop = top
		const mid = win.indexAt(top + win.viewH / 2)
		// With every row drawn (fewer than the window's threshold), only those within a screen of it
		// are drawn full; a scroll brings the rest in as it would in a window. Each batch repaints
		// the whole table, so a hundred rows off the screen would cost a frame each two rows.
		const near = win.on ? Infinity : Math.ceil(win.viewH / (rowH + 1)) + 2
		fullFar = 0
		for (let i = first; i < end; i++) {
			const it = win.at(i)
			if (it.kind !== 'row' || vm.isPending(it.id)) continue
			const d = Math.abs(i - mid)
			if (fullNow.has(it.id) || must.has(it.id)) keep.add(it.id)
			else if (d <= near) want.push({ id: it.id, d })
			else fullFar++
		}
		// The row in edit, drawn on its own wherever the table is scrolled.
		if (editRow !== null) keep.add(editRow)
		want.sort((a, b) => a.d - b.d)
		// A batch is the frame callback's (fullTick); a scroll's own frame draws full only a row or
		// two coming in, so a frame never pays for two batches.
		const tick = fullTick !== fullSeen
		fullSeen = fullTick
		const budget = tick ? Math.max(fullNow.size ? 2 : 1, Math.floor(FULL_MS / perRow)) : want.length <= 3 || !(positional || filling) ? want.length : 0
		for (const w of want.slice(0, budget)) keep.add(w.id)
		fullLeft = want.length > budget
		// The same set while nothing changes, so a scroll inside the drawn rows wakes no row.
		if (keep.size === fullNow.size && [...keep].every((id) => fullNow.has(id))) return fullNow
		return (fullNow = keep)
	})
	/** Rows still light: their turn comes next frame, timed, so the next batch fits FULL_MS. */
	$effect(() => {
		const f = full
		if (!f) return
		const { start, end } = win.near
		let left = -fullFar
		for (let i = start; i < end; i++) {
			const it = win.at(i)
			if (it.kind === 'row' && !vm.isPending(it.id) && !f.has(it.id)) left++
		}
		if (left <= 0 || fullFrame) return
		fullFrame = requestAnimationFrame(function up() {
			// A part went in since the last frame, or the rest of the rows are being let out a step a
			// frame: drawing that is the frame's work, the rest wait for one without. (Both in one frame
			// was 50 to 70 ms on a slow CPU, the table's own drawing twice.)
			if ((vm.filling && parted) || whileFilling.easing()) {
				parted = false
				fullFrame = requestAnimationFrame(up)
				return
			}
			fullFrame = 0
			const before = fullNow.size
			const t0 = performance.now()
			fullTick++
			flushSync()
			const n = fullNow.size - before
			if (n > 0) perRow = Math.min(50, Math.max(0.05, 0.6 * perRow + 0.4 * ((performance.now() - t0) / n)))
		})
	})
	$effect(() => () => cancelAnimationFrame(fullFrame))
	let parted = false
	$effect.pre(() => {
		void vm.order
		parted = true
	})
	/** A light row's cells' classes, one string a column (a class directive each costs an effect a cell). */
	const lightClass = $derived(shape.map((c) => ['dv-cell dv-light-cell', c.frozen && 'dv-sticky', c.lastFrozen && 'lastfrozen', c.end && 'end', c.wrap && 'wrap', c.field.primary && 'primary'].filter(Boolean).join(' ')))
	/** A light row drawn once, hidden, in Svelte (so its cells carry the table's style); each light
	 *  row is a copy of it with its texts filled in: no effect a cell, so a fast scroll's thirty new
	 *  rows cost a copy each rather than three hundred cells' effects. */
	let lightProto = $state<HTMLElement>()
	const lightFill = (id: string) => (node: HTMLElement) => {
		if (!lightProto) return
		const copy = lightProto.cloneNode(true) as HTMLElement
		const kids = copy.children
		shape.forEach((c, j) => {
			const cell = kids[j + 1] as HTMLElement
			cell.setAttribute('role', 'gridcell')
			cell.dataset.cell = ''
			cell.dataset.row = id
			cell.dataset.field = c.field.id
			cell.textContent = lightText(id, c.field)
		})
		node.replaceChildren(...copy.childNodes)
	}
	/** A pending row: a copy of the one drawn hidden (pendingProto), a grey bar in each cell, of a
	 *  width that varies by row and column. A thumb dragged through unfetched rows brings sixty a
	 *  frame, so they cost a copy each, not a Skeleton a cell. */
	let pendingProto = $state<HTMLElement>()
	const pendingFill = (i: number) => (node: HTMLElement) => {
		if (!pendingProto) return
		const copy = pendingProto.cloneNode(true) as HTMLElement
		const kids = copy.children
		shape.forEach((c, j) => {
			const bar = kids[j + 1]?.firstElementChild as HTMLElement | null
			if (bar) bar.style.width = `${(c.field.primary ? 45 : 30) + ((i * 17 + j * 5) % 35)}%`
		})
		node.replaceChildren(...copy.childNodes)
	}
	/** A light row's value: its text, as a copy of it reads (a full row draws chips, links and boxes). */
	const lightText = (id: string, f: Field) => {
		const v = vm.cell(id, f.id).value
		return f.type === 'checkbox' ? (v === true ? '✓' : '') : copyValueText(v, f, vm.kinds)
	}
	// A server-paged source (sources/paged) fetches the rows near the screen. It never groups, so
	// each item is a row, at its place in the query.
	$effect(() => {
		const s = vm.source
		if (!isPaged(s) || !positional) return
		const { start, end } = win.range
		s.want(start, end)
	})
	// Keys and the bulk bar bring a row that isn't drawn into view (vm.reveal).
	$effect(() => {
		// The cleanup clears this model, not the next one the prop already gives.
		const m = vm
		if (behind) return
		const reveal = (id: string) => {
			const key = positional ? keyOfRow(id) : shownKey(id)
			if (key !== undefined) return win.reveal(key, () => root?.querySelector(`[data-row-id="${CSS.escape(id)}"]`))
		}
		vm.reveal = reveal
		return () => {
			if (m.reveal === reveal) m.reveal = null
		}
	})

	/** A drag in progress: columns (with where it would drop) or rows. */
	let colDrag = $state.raw<{ id: string; at: number; x: number } | null>(null)
	let rowDrag = $state.raw<{ ids: string[]; at: number; y: number } | null>(null)
	/** The column being dragged, set at the drag's start and end only, as `movingRows` is: every value reads it. */
	let movingCol = $state<string | null>(null)
	/** The rows being dragged, set at the drag's start and end only: each row reads it, and a row
	 * shouldn't redraw on every pointer move (at 1,000 rows that was the drag's lag). */
	let movingRows = $state.raw<Set<string> | null>(null)

	const focusGrid = () => root?.focus({ preventScroll: true })

	// --- values

	function cellDown(e: PointerEvent) {
		if (e.button !== 0) return
		const c = cellAt(e.clientX, e.clientY)
		if (!c) return
		if (vm.sel.isEditing(c.row, c.field)) return
		e.preventDefault()
		focusGrid()
		if (e.pointerType === 'touch') return touchCell(e, c)
		vm.sel.pick(c, e.shiftKey)
		const plain = !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey
		dragFrom(e, {
			scroller,
			move: (ev) => {
				const to = cellAt(ev.clientX, ev.clientY)
				if (to) vm.sel.pick(to, true)
			},
			// A plain click on a value types into it (a checkbox ticks itself), or opens its row
			// (ViewHost's `open="row"`); a drag or a ⇧-click selects.
			end: (dragged, _, cancelled) => {
				if (!dragged && !cancelled && plain) clickCell(c, e.target)
			},
		})
	}

	/**
	 * A click on a value. With `open="row"`, it opens the row, unless it was on a link or button in
	 * the value (that does its own thing) or text in it is selected; otherwise it types into it.
	 */
	const clickCell = (c: { row: string; field: string }, target: EventTarget | null) => {
		if (vm.opens !== 'row' || !vm.canOpen) return editOnClick(c)
		if (target instanceof Element && target.closest('a, button, input, [role="button"]')) return
		if (String(document.getSelection() ?? '').trim()) return
		vm.open(c.row)
	}
	/** A click on a value types into it; a checkbox ticks itself, unless its kind has an editor. */
	const editOnClick = (c: { row: string; field: string }) => {
		if (vm.field(c.field)?.type !== 'checkbox' || vm.kind(vm.field(c.field) ?? {})?.editor) vm.startEdit(c)
	}

	/**
	 * A finger on a value: a tap is a click (it types into the value), a swipe scrolls, a long press
	 * opens the row's menu where it rests (it doesn't start an edit), and a long press then a move
	 * drags the row, when rows can move. Selecting a range of values is the mouse's and the keys'.
	 */
	function touchCell(e: PointerEvent, c: { row: string; field: string }) {
		const tap = () => {
			vm.sel.pick(c)
			clickCell(c, e.target)
		}
		const { clientX: x, clientY: y } = e
		const menu = () => {
			if (!vm.sel.inRange(c.row, c.field) && !vm.sel.isRow(c.row)) vm.sel.pick(c)
			vm.menu = { x, y, row: c.row, field: c.field }
			return () => {
				const m = vm.menu
				if (m && m.row === c.row && m.x === x && m.y === y) vm.menu = null
			}
		}
		if (vm.canDragRows) moveRows(e, c.row, tap, menu)
		else tapOrHold(e, tap, menu)
	}

	/** Right-click on a value: the row's menu, with the value's own items. A value outside the range becomes the selection. */
	function cellMenu(e: MouseEvent) {
		const c = cellAt(e.clientX, e.clientY)
		if (!c || vm.sel.isEditing(c.row, c.field)) return
		e.preventDefault()
		focusGrid()
		// A value in one of the selected rows keeps them: the menu is for all of them.
		if (!vm.sel.inRange(c.row, c.field) && !vm.sel.isRow(c.row)) vm.sel.pick(c)
		vm.menu = { x: e.clientX, y: e.clientY, row: c.row, field: c.field }
	}

	/** A double-click on a picture opens it in the lightbox (a click already edits any other value). */
	function cellDouble(e: MouseEvent) {
		const img = (e.target as HTMLElement).closest('[data-cell]')?.querySelector<HTMLImageElement>('.dv-thumb img')
		if (img) openLightbox(img)
	}

	function fillDown(e: PointerEvent) {
		if (e.button !== 0) return
		e.preventDefault()
		e.stopPropagation()
		vm.sel.beginStretch()
		dragFrom(e, {
			slop: 0,
			scroller,
			move: (ev) => {
				const row = root && rowAt(ev.clientX, ev.clientY, root)
				if (row) vm.sel.stretchTo(row)
			},
			// A drag fills the rows it adds from the rows it began with; ⌥ only selects them.
			// Esc: the range stays selected, nothing is filled.
			end: (_, ev, cancelled) => {
				const st = vm.sel.endStretch()
				if (st && !ev.altKey && !cancelled) vm.fillStretch(st)
				focusGrid()
			},
		})
	}

	// --- rows

	function rowDown(e: PointerEvent, id: string) {
		if (e.button !== 0) return
		e.preventDefault()
		focusGrid()
		// The checkbox ticks or unticks its row and keeps the others (as a list of checkboxes does);
		// Shift extends from the last one; a drag down the gutter adds the rows it passes.
		const base = vm.sel.rows.filter((r) => r !== id)
		vm.sel.pickRow(id, e.shiftKey ? 'extend' : 'toggle')
		if (e.shiftKey) return
		dragFrom(e, {
			scroller,
			move: (ev) => {
				const to = root && rowAt(ev.clientX, ev.clientY, root)
				if (to) vm.sel.sweepRows(to, base)
			},
			end: () => {},
		})
	}

	/** The visible part of the table, which a ghost row is clipped to. */
	const view = () => scroller?.getBoundingClientRect()
	/** The part of the view rows show in: above the sticky summary row, so a ghost never covers it. */
	const body = () => {
		const v = view()
		const foot = root?.querySelector('.dv-foot')?.getBoundingClientRect()
		return v && foot && foot.top < v.bottom ? new DOMRect(v.x, v.y, v.width, foot.top - v.y) : v
	}

	function gripDown(e: PointerEvent, id: string, open: () => void) {
		if (!vm.canDragRows) {
			open()
			return
		}
		moveRows(e, id, open)
	}

	/**
	 * A press that drags row `id` (with the other selected rows) to a new place; a press that doesn't
	 * move is `onclick`. `hold`: on a touch screen the row drags only once held, and held still it
	 * does `hold` (opens the row's menu).
	 */
	function moveRows(e: PointerEvent, id: string, onclick: () => void, hold?: () => () => void) {
		const ids = vm.rowsFor(id)
		const from = root?.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`)?.dataset.group ?? ''
		let ghost: Ghost | null = null
		dragFrom(e, {
			scroller,
			hold,
			start: () => {
				rowDrag = { ids, at: -1, y: 0 }
				movingRows = new Set(ids)
				const el = root?.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`)
				if (el) ghost = liftGhost([el], e, { axis: 'y', count: ids.length, clip: body() })
			},
			move: (ev) => {
				ghost?.move(ev)
				const els = [...(root?.querySelectorAll<HTMLElement>('[data-row-id]') ?? [])]
				const at = dropIndex(els, ev.clientY, 'y')
				const ref = els[Math.min(at, els.length - 1)]?.getBoundingClientRect()
				const box = scroller?.getBoundingClientRect()
				if (!ref || !box || !scroller) return
				const y = (at >= els.length ? ref.bottom : ref.top) - box.top + scroller.scrollTop
				if (rowDrag?.at !== at || rowDrag.y !== y) rowDrag = { ids, at, y }
			},
			end: (dragged, _, cancelled) => {
				const d = rowDrag
				rowDrag = null
				movingRows = null
				// The ghost settles onto the row in its new place, or back where it was.
				const back = () => ghost?.drop('start')
				if (!dragged) return cancelled ? back() : (back(), onclick())
				if (!d || d.at < 0 || cancelled) return back()
				const els = [...(root?.querySelectorAll<HTMLElement>('[data-row-id]') ?? [])]
				const target = els[d.at] ?? null
				const before = target?.dataset.rowId ?? null
				// Into the group of the row it lands before (or of the last row, at the end).
				const to = (target ?? els.at(-1))?.dataset.group ?? ''
				if (before && ids.includes(before) && to === from) return back()
				ghost?.drop(() => root?.querySelector(`[data-row-id="${CSS.escape(id)}"]`))
				vm.moveRowsBefore(ids, before, vm.result.groups ? { from, to } : undefined)
			},
		})
	}

	// --- columns

	function headerGrab(e: PointerEvent, id: string) {
		let ghost: Ghost | null = null
		dragFrom(e, {
			scroller,
			start: () => {
				colDrag = { id, at: -1, x: 0 }
				movingCol = id
				const box = view()
				const cells = [root?.querySelector<HTMLElement>(`[data-col-head="${CSS.escape(id)}"]`), ...(root?.querySelectorAll<HTMLElement>(`[data-cell][data-field="${CSS.escape(id)}"]`) ?? [])].filter(
					(el): el is HTMLElement => !!el && (!box || (el.getBoundingClientRect().bottom > box.top && el.getBoundingClientRect().top < box.bottom)),
				)
				if (cells.length) ghost = liftGhost(cells, e, { axis: 'x', stack: true, clip: body() })
			},
			move: (ev) => {
				ghost?.move(ev)
				const els = [...(root?.querySelectorAll<HTMLElement>('[data-col-head]') ?? [])]
				const at = dropIndex(els, ev.clientX, 'x')
				const ref = els[Math.min(at, els.length - 1)]?.getBoundingClientRect()
				const box = scroller?.getBoundingClientRect()
				if (!ref || !box || !scroller) return
				const x = (at >= els.length ? ref.right : ref.left) - box.left + scroller.scrollLeft
				if (colDrag?.at !== at || colDrag.x !== x) colDrag = { id, at, x }
			},
			end: (dragged, _, cancelled) => {
				const d = colDrag
				colDrag = null
				movingCol = null
				if (!dragged || !d || d.at < 0 || cancelled) return ghost?.drop('start')
				ghost?.drop(() => root?.querySelector(`[data-col-head="${CSS.escape(id)}"]`))
				moveFieldBefore(vm.view, id, vm.fieldIds[d.at] ?? null)
			},
		})
	}

	// --- a value's copy button (Notion's): on the cell under the pointer, and on the focused cell
	// while the table has focus. Only those cells draw one, so a long table doesn't hold a button per
	// value. It is out of the Tab order: the grid is one Tab stop, and ⌘C copies the focused value.
	const copyOn = $derived(kitHost().copyButtons?.() ?? true)
	// The cell under the pointer: a slot per row, holding the field under the pointer in that row. A
	// cell reads only its own row's slot, so moving from one cell to the next wakes the cells of those
	// two rows, not every drawn cell (one `hoverCell` value was read by all of them).
	class Slot {
		field = $state<string | null>(null)
	}
	const slots = new Map<string, Slot>()
	// A row's aria-rowindex as a string. Svelte types it as a number, but a value that isn't a string
	// makes set_attribute look up the element's setters (a getAttribute('is') per row drawn).
	const ariaRow = (i: number) => String(i + 2) as unknown as number
	const slot = (row: string) => {
		let s = slots.get(row)
		if (!s) slots.set(row, (s = new Slot()))
		return s
	}
	let hoverRow: string | null = null
	function hover(row: string | null, field: string | null = null) {
		if (hoverRow !== null && hoverRow !== row) slot(hoverRow).field = null
		hoverRow = row
		if (row !== null) slot(row).field = field
	}
	function pointerOver(e: PointerEvent) {
		const cell = (e.target as Element).closest?.<HTMLElement>('[data-cell]')
		hover(cell ? cell.dataset.row! : null, cell?.dataset.field ?? null)
	}
	/** What a cell's copy button copies, '' for none: not the title (it has Open), a kind's own control, nor a value with no text. */
	const copyOf = (row: string, field: Field) => (field.primary || vm.kind(field)?.live ? '' : copyValueText(vm.cell(row, field.id).value, field, vm.kinds))

	// --- keys and the clipboard

	function onkeydown(e: KeyboardEvent) {
		if (vm.sel.editing || passedByEditor(e)) return
		const at = vm.sel.focus
		// ↵ or Space on a value whose cell is a control of its own (a field kind's button cell marks it
		// `data-cell-press`) presses it, as a click does.
		if (at && (e.key === 'Enter' || e.key === ' ') && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && vm.kind(vm.field(at.field) ?? {})?.cell) {
			const press = scroller?.querySelector<HTMLElement>(`[data-cell][data-row="${CSS.escape(at.row)}"][data-field="${CSS.escape(at.field)}"] [data-cell-press]`)
			if (press) {
				e.preventDefault()
				press.click()
				return
			}
		}
		// ⌘Enter opens the row; ⌘/ (or the menu key, ⇧F10) opens its menu at the value, or at the
		// first ticked row's number when whole rows are selected.
		if (at && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) return (e.preventDefault(), vm.open(at.row))
		if (isRowMenuKey(e) && (at || vm.sel.rows.length)) {
			e.preventDefault()
			if (at) {
				const r = scroller?.querySelector(`[data-row="${CSS.escape(at.row)}"][data-field="${CSS.escape(at.field)}"]`)?.getBoundingClientRect()
				if (r) vm.menu = { x: r.left + 8, y: r.bottom, row: at.row, field: at.field, keyboard: true }
			} else {
				const row = pickedInOrder(vm)[0] ?? vm.sel.rows[0]
				const r = root?.querySelector(`[data-row-id="${CSS.escape(row)}"] [data-testid="row-pick"]`)?.getBoundingClientRect()
				if (r) vm.menu = { x: r.left + 4, y: r.bottom, row, keyboard: true }
			}
			return
		}
		if (tableKey(e, vm)) e.preventDefault()
	}
	// A row that moves (a change from outside, a sort) takes its open editor along, and the browser drops
	// the focus, some without a word (onLeave hears the others): it goes back, and the typing goes on.
	$effect(() => {
		void vm.rows
		if (untrack(() => vm.sel.editing) && document.activeElement === document.body) root?.querySelector<HTMLElement>('.dv-edit:is(input, textarea), .dv-edit-unit input, .dv-rich-doc')?.focus()
	})

	function oncopy(e: ClipboardEvent) {
		if (vm.sel.editing || (!vm.sel.size && !vm.sel.rows.length)) return
		e.preventDefault()
		vm.copyTo(e.clipboardData, e.type === 'cut')
	}
	function onpaste(e: ClipboardEvent) {
		if (vm.sel.editing) return
		e.preventDefault()
		vm.paste(e.clipboardData?.getData('text/plain') ?? '', e.clipboardData?.getData(CELLS_TYPE))
	}

	// The focused value scrolls into view (clear of the frozen columns and the header), drawn first
	// when it's a row the window left out. Again when its editor opens: a value scrolled half out of
	// view since it took the focus would have its editor cut off at the edge.
	$effect(() => {
		const f = vm.sel.focus
		const editing = !!vm.sel.editing
		// Not a value selected when the view was left, which may be off the screen.
		if (!f || !root || comingBack(untrack(() => vm))) return
		const r = root
		const key = untrack(() => shownKey(f.row))
		const find = () => r.querySelector<HTMLElement>(`[data-cell][data-row="${CSS.escape(f.row)}"][data-field="${CSS.escape(f.field)}"]`)
		// An editor wider or taller than its cell (a long text's, a choice list, a date panel) comes
		// into view whole, once it's drawn.
		const card = () => editing && requestAnimationFrame(() => find()?.querySelector('.dv-edit, .dv-choose')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
		if (key === undefined) return void (find()?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), card())
		// Scrolled to once a pane's width has eased (the row a side page closed on, off screen), so
		// drawing the rows it scrolls to doesn't hold up the ease's first frame. At once otherwise.
		return paneEasing.after(() => void win.reveal(key, find).then(card))
	})

	// A group's heading stays under the header while its rows scroll past, pushed up by the next
	// one. The rows are flat and windowed, so a copy is held there, not the heading itself.
	let headRow = $state<HTMLElement>()
	let bodyEl = $state<HTMLElement>()
	let held = $state<{ key: string; shift: number } | null>(null)
	const heldGroup = $derived(held ? vm.result.groups?.find((g) => g.key === held?.key) : undefined)
	let holdFrame = 0
	function holdGroup() {
		if (holdFrame) return
		holdFrame = requestAnimationFrame(() => {
			holdFrame = 0
			if (!vm.result.groups || !bodyEl || !headRow) return void (held = null)
			const drawn = drawnIn(bodyEl.querySelector('.dv-drawn'))
			const h = drawn.find((el) => el.dataset.groupHead !== undefined)?.offsetHeight ?? 40
			const next = stuckGroup(drawn, headRow.getBoundingClientRect().bottom, h)
			if (next?.key !== held?.key || next?.shift !== held?.shift) held = next
		})
	}
	$effect(() => {
		void win.range
		void win.drawn
		void vm.result.groups
		// Behind a list (a page open beside it in a narrow space) nothing of it shows: no heading to hold, nor a layout to read each part.
		if (vm.layout !== vm.view.kind) return
		holdGroup()
		return () => (cancelAnimationFrame(holdFrame), (holdFrame = 0))
	})

	// Typing ends: focus comes back to the table.
	let wasEditing = false
	$effect(() => {
		const now = !!vm.sel.editing
		if (wasEditing && !now) queueMicrotask(focusGrid)
		wasEditing = now
	})

	const IN = 1
	const TOP = 2
	const BOTTOM = 4
	const LEFT = 8
	const RIGHT = 16
	const FOCUS = 32
	const EDITING = 64
	const FILL = 128
	/**
	 * How the selection shows on a row: where it is in the range (`at`: 0 outside it, else IN, with TOP
	 * and BOTTOM for the first and last row), the range's columns, the fields of the selected value and
	 * the one in edit when they're in it, and whether the fill handle is on it.
	 */
	type RowMarks = { at: number; c0: number; c1: number; focus: string | null; typing: string | null; fill: boolean }
	/** A row's part in it, null for the rows it doesn't touch, so moving it wakes none of their values. */
	const marksOn = (id: string): RowMarks | null => {
		const m = marks
		if (!m) return null
		// With no range a row doesn't ask its place, so rows sorted or added elsewhere don't have every value checked.
		const i = m.r0 < 0 ? -1 : indexOf(id)
		const at = i < 0 || i < m.r0 || i > m.r1 ? 0 : IN | (i === m.r0 ? TOP : 0) | (i === m.r1 ? BOTTOM : 0)
		const focus = m.focusRow === id ? m.focusField : null
		const typing = m.editRow === id ? m.editField : null
		return at || focus !== null || typing !== null ? { at, c0: m.c0, c1: m.c1, focus, typing, fill: canFill && !!(at & BOTTOM) && m.editRow === null } : null
	}
	/** Whether the range's frame reaches a row, or the row just above or below it. */
	const byRange = (i: number) => !!marks && marks.r0 >= 0 && i >= marks.r0 - 1 && i <= marks.r1 + 1
	/**
	 * How the selection shows on a value, as one number, so a value has one thing to watch and draws
	 * again only when it changes: its part of the range's frame, and whether it's the selected value,
	 * the one in edit, or the one with the fill handle (the range's last).
	 */
	const lookOf = (on: RowMarks | null, j: number, field: string) =>
		!on ? 0 : (on.at && j >= on.c0 && j <= on.c1 ? on.at | (j === on.c0 ? LEFT : 0) | (j === on.c1 ? RIGHT : 0) : 0) | (on.focus === field ? FOCUS : 0) | (on.typing === field ? EDITING : 0) | (on.fill && j === on.c1 ? FILL : 0)
	/** The range's frame on a value, as classes, by its look's part in it. */
	const FRAME = Array.from({ length: FOCUS }, (_, n) => (n & IN ? `in${n & TOP ? ' t' : ''}${n & BOTTOM ? ' b' : ''}${n & LEFT ? ' l' : ''}${n & RIGHT ? ' r' : ''}` : ''))
	/** The summary row only draws the frozen edge once a column has a calculation. */
	const hasSummaries = $derived(Object.keys(vm.view.summaries).length > 0)
	const ariaRows = $derived((positional ? vm.order.length : vm.result.rows.length) + 1)
	/** Whether every row is selected, for the header's checkbox (over a positional source: every row the query matches). */
	const allPicked = $derived(vm.sel.all || (vm.sel.rows.length > 0 && vm.sel.rows.length === vm.rows.length && (!positional || vm.fills)))
</script>

{#snippet groupHeading(g: RowGroup, testid: string)}
	<GroupHeader label={g.label} hue={g.hue as Hue | undefined} count={rowCount(g)} measure={g.measure} collapsed={g.collapsed} ontoggle={() => vm.toggleGroup(g.key)} data-testid={testid}>
		{#snippet actions()}
			{#if vm.source.addRow}
				<Button variant="ghost" size="icon-sm" class="text-muted-foreground" aria-label="New {vm.words.row} in {g.label}" onclick={() => (g.key ? vm.addRowIn(g.key) : vm.addRow())} data-testid="group-add" {@attach shellTooltip({ text: `New ${vm.words.row} in this group` })}><ParasolIcon name="lucide:plus" class="size-4" /></Button>
			{/if}
		{/snippet}
	</GroupHeader>
{/snippet}

{#snippet row(id: string, gkey: string, key: string)}
	{#if vm.isPending(id)}{@render pendingRow(id, key)}{:else if full && !full.has(id)}{@render lightRow(id, gkey, key)}{:else}{@render shownRow(id, gkey, key)}{/if}
{/snippet}

<!-- A row waiting its turn to draw full (`full`): its values as text, in the same cells, as tall as the full row was when last drawn. -->
{#snippet lightRow(id: string, gkey: string, key: string)}
	{@const i = indexOf(id)}
	{@const picked = anyRow && vm.sel.isRow(id)}
	{@const h = win.heightOf(key)}
	<div class="dv-row dv-light" class:odd={isOdd(key, i)} role="row" aria-rowindex={ariaRow(i)} aria-selected={picked ? 'true' : 'false'} class:selected={picked && vm.showsSelected(id)} class:hiddenrow={hiddenSet.has(id)} class:dimrow={!!vm.result.dim?.[id]} style:height={h ? `${h}px` : undefined} style:grid-template-columns={rowTpl} data-row-id={id} data-group={gkey} data-testid="light-row" {@attach win.on && win.measure(key)} {@attach lightFill(id)}>
	</div>
{/snippet}

<!-- A row a server-paged source hasn't fetched yet (sources/paged): a grey bar in each cell until it comes. -->
{#snippet pendingRow(id: string, key: string)}
	{@const i = indexOf(id)}
	<div class="dv-row dv-pending" class:odd={isOdd(key, i)} role="row" aria-rowindex={ariaRow(i)} aria-busy="true" style:grid-template-columns={rowTpl} data-row-id={id} data-testid="pending-row" {@attach win.on && win.measure(key)} {@attach pendingFill(i)}></div>
{/snippet}

{#snippet shownRow(id: string, gkey: string, key: string)}
	<!-- What every value of the row reads, read once for the row: a list of thousands of readers is slow to leave. -->
	{@const m = vm}
	{@const source = m.source}
	{@const kinds = m.kinds}
	{@const lifted = movingCol}
	{@const i = indexOf(id)}
	{@const hidden = hiddenSet.has(id)}
	{@const picked = anyRow && vm.sel.isRow(id)}
	{@const on = marksOn(id)}
	<!-- The slot on its own: a signal isn't followed by the derived that made it, only by one that reads it after. -->
	{@const spot = slot(id)}
	{@const over = copyOn ? spot.field : null}
	<!-- A row with nothing reaching past its edges (no selection frame, fill handle or editor near
	     it) is `still`: off screen, the browser skips its style and layout (1,000 rows). -->
	{@const still = !win.on && !byRange(i) && !on?.typing && !picked && vm.opened !== id && !movingRows?.has(id)}
	<div class="dv-row" class:still class:odd={isOdd(key, i)} role="row" aria-rowindex={ariaRow(i)} aria-selected={picked ? 'true' : 'false'} class:selected={picked && vm.showsSelected(id)} class:opened={vm.opened === id} class:hiddenrow={hidden} class:dimrow={!!vm.result.dim?.[id]} class:moving={movingRows?.has(id)} style:grid-template-columns={rowTpl} data-row-id={id} data-group={gkey} {@attach win.on && win.measure(key)}
		>{#if gutterOn}<div class="dv-sticky dv-gut" role="rowheader"
			><RowGutter {vm} {id} on={picked} n={i + 1} {hidden} {noGrip} numbered={numbered || !vm.rowNumbers} onselectdown={(e) => rowDown(e, id)} ongripdown={(e, open) => gripDown(e, id, open)} /></div
		>{:else}<div class="dv-sticky dv-gut" role="gridcell"></div>{/if}
		<!-- A cell is drawn with as little as it can be: no space between its parts, and what most cells
		     never show (the copy button, the typed-over mark, the save mark, the fill handle and the title's
		     Open button) under one test, so a plain value costs three blocks, not eight (scrolling draws
		     every cell of each row that comes into view). -->{#each shape as c, j (c.field.id)}
			{@const d = m.cell(id, c.field.id)}
			{@const look = lookOf(on, j, c.field.id)}
			<div
				role="gridcell"
				id="dv-{id}-{c.field.id}"
				class="dv-cell {FRAME[look & (FOCUS - 1)]}"
				class:dv-sticky={c.frozen}
				class:lastfrozen={c.lastFrozen}
				class:focus={!!(look & FOCUS)}
				class:hasfill={!!(look & FILL)}
				class:editing={!!(look & EDITING)}
				class:formula={d.origin === 'formula'}
				class:end={c.end}
				class:wrap={c.wrap}
				class:lifted={lifted === c.field.id}
				class:primary={c.field.primary}
				style:left={c.frozen ? `${lefts[j]}px` : undefined}
				aria-selected={look & IN ? 'true' : 'false'}
				aria-readonly={c.field.readOnly || undefined}
				data-cell
				data-row={id}
				data-field={c.field.id}
				data-origin={d.origin}
				data-testid="cell"
				>{#if look & EDITING}<CellEditor field={c.field} value={d.value} seed={vm.sel.seed} wrap={c.wrap} title={c.field.id === vm.primary?.id} count={vm.editTargets?.length ?? 1} kinds={vm.kinds} rows={vm.editTargets ? [...new Set(vm.editTargets.map((t) => t.row))] : [id]} align={c.end ? 'end' : 'start'} onoptions={vm.canEditOptions(c.field) ? () => vm.editOptions(c.field.id) : undefined} create={vm.canAddOption(c.field)} oncommit={(t, m) => vm.commitEdit(t, m, { row: id, field: c.field.id })} oncancel={(typed) => vm.cancelEdit(typed)} />{/if}<div class="dv-val"
					>{#if c.field.primary}<RowIcon vm={m} {id} place="table" />{/if}<CellValue field={c.field} value={d.value} error={d.error} {kinds} row={id} grid wrap={c.wrap} muted={d.origin === 'formula' && c.field.type === 'text' && !c.field.primary} ontoggle={!writable(source, c.field.id) ? undefined : () => vm.setAll([{ row: id, field: c.field.id }], d.value === true ? 'no' : 'yes')} /></div
				>{#if (c.field.primary && m.canOpen) || (!(look & EDITING) && ((look & FOCUS && copyOn) || over === c.field.id)) || isOverride(d) || source.sync?.cellState(id, c.field.id) || look & FILL}
					{#if c.field.primary && !(look & EDITING) && vm.canOpen && vm.opens !== 'row'}
						<Button variant="outline" size="xs" class={['dv-open h-6 gap-1.5 bg-background text-label font-medium text-muted-foreground', openIconOnly ? 'w-6 px-0' : 'px-2']} aria-label={openIconOnly ? 'Open' : undefined} onpointerdown={(e) => e.stopPropagation()} ondblclick={(e) => e.stopPropagation()} onclick={() => vm.open(id)} data-testid="open-row" data-search-skip {@attach shellTooltip({ text: openTip(vm.view), keys: '⌘↵' })}><ParasolIcon name="lucide:panel-right-open" class="size-3.5" />{#if !openIconOnly}Open{/if}</Button>
					{/if}
					{#if copyOn && !(look & EDITING) && (look & FOCUS || over === c.field.id)}
						{@const text = copyOf(id, c.field)}
						{#if text}
							<!-- A press here leaves the selection and the grid's focus where they are. -->
							<span class="dv-copy" class:focus={!!(look & FOCUS)} class:end={c.end}><CopyButton {text} variant="outline" size="icon-xs" class="dv-copy-button rounded-lg" aria-label="Copy {c.field.name}" tabindex={-1} onpointerdown={(e: PointerEvent) => (e.stopPropagation(), e.preventDefault())} ondblclick={(e: MouseEvent) => e.stopPropagation()} data-testid="copy-cell" /></span>
						{/if}
					{/if}
					{#if isOverride(d)}
						<span class="dv-typed" data-testid="typed-over" {@attach shellTooltip({ text: 'Typed over the formula. Delete goes back to it.' })}></span>
					{/if}
					<SyncMark {source} row={id} field={c.field.id} />
					{#if look & FILL && look & FOCUS}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div class="dv-fill" onpointerdown={fillDown} data-testid="fill-handle" {@attach shellTooltip({ text: 'Drag to fill down (or up) from these values. Hold ⌥ to only select.' })}></div>
					{:else if look & FILL}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div class="dv-fill" onpointerdown={fillDown} data-testid="fill-handle"></div>
					{/if}
				{/if}</div
			>
		{/each}<div></div></div>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	bind:this={root}
	class="dv-table"
	class:nolines={!showsLines(vm.view)}
	class:baregut={!gutterOn}
	class:striped
	class:norules={rowStyleOf(vm.view) !== 'lines'}
	class:rowopens={vm.opens === 'row' && vm.canOpen}
	role="grid"
	aria-label="Table"
	aria-rowcount={ariaRows}
	aria-colcount={cols.length + 1}
	aria-multiselectable="true"
	tabindex="0"
	data-focus-park
	aria-activedescendant={vm.sel.focus ? `dv-${vm.sel.focus.row}-${vm.sel.focus.field}` : undefined}
	{onkeydown}
	{oncopy}
	oncut={oncopy}
	{onpaste}
	data-testid="table"
	{@attach marquee(vm)}
	{@attach holdsTouch}
>
	<!-- Pointer only: which cell is under the pointer, for its copy button (the focused cell has its own). -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="dv-scroll parasol-scroll-inset" class:scrolledx={scrolledX} bind:this={scroller} onpointerover={pointerOver} onpointerleave={() => hover(null)} {@attach win.scroller} {@attach place} {@attach searchScrollsToTop(vm.view.search)} {@attach markScrolls()} onscroll={() => ((scrolledX = (scroller?.scrollLeft ?? 0) > 0), holdGroup())} style:scroll-padding-left="{frozenWidth}px" style:--rowh="{rowH}px" style:--grouph="{GROUP_H}px" style:--moreh="{MORE_H}px">
		<div class="dv-inner" style:width="{Math.max(width, room)}px" style:--dv-cols={sizing ?? tpl}>
			<!-- svelte-ignore a11y_interactive_supports_focus -->
			<div class="dv-row dv-headrow" role="row" aria-rowindex="1" style:grid-template-columns={tpl} bind:this={headRow}>
				<div class="dv-sticky dv-gut dv-all" class:bare={!gutterOn} role={vm.checkboxes ? 'columnheader' : 'gridcell'}>
					{#if vm.checkboxes}<button type="button" class="dv-allbox" class:on={vm.sel.count > 0} role="checkbox" aria-checked={!vm.sel.count ? 'false' : allPicked ? 'true' : 'mixed'} aria-label="Select all {vm.words.rows}" tabindex="-1" onclick={() => (allPicked ? vm.sel.clear() : vm.sel.selectAllRows())} data-testid="select-all"
						>{#if vm.sel.count}<svg viewBox="0 0 16 16" aria-hidden="true"><path d={allPicked ? 'M3.5 8.5l3 3 6-7' : 'M4 8h8'} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>{/if}</button
					>{/if}
				</div>
				{#each cols as c (c.field.id)}
					<div role="columnheader" class="dv-hcell" class:dv-sticky={c.frozen} class:lastfrozen={c.lastFrozen} class:dragging={movingCol === c.field.id} style:left={c.frozen ? `${c.left}px` : undefined} data-col-head={c.field.id}>
						<HeaderCell {vm} col={c} ongrab={(e) => headerGrab(e, c.field.id)} onpin={() => cols.forEach((x) => setWidth(vm.view, x.field.id, x.width))} onsizing={(on) => (sizing = on ? tpl : null)} />
					</div>
				{/each}
				<!-- A header cell when it holds the add button, else a plain cell (a header must have a name). -->
				<div class="dv-hcell dv-addcol" role={vm.source.addField ? 'columnheader' : 'gridcell'}>
					{#if vm.source.addField}
						<DropdownMenu.Root>
							<DropdownMenu.Trigger>
								{#snippet child({ props })}
									<Button {...props} variant="ghost" size="icon-sm" class={quietIcon} aria-label="Add {vm.words.aProperty}" data-testid="add-property" {@attach shellTooltip({ text: `Add ${vm.words.aProperty}` })}><ParasolIcon name="lucide:plus" class="size-4" /></Button>
								{/snippet}
							</DropdownMenu.Trigger>
							<DropdownMenu.Content align="end" class="min-w-44">
								<!-- Parasol UI's types, then the app's addable kinds (vm.addChoices). The new property's header opens its name, ready to type. -->
								{#each vm.addChoices as c (c.key)}
									<DropdownMenu.Item onSelect={() => (vm.naming = vm.addProperty(c) ?? null)} data-testid="add-{c.slug}"><ParasolIcon name={c.icon} />{c.label}</DropdownMenu.Item>
								{/each}
							</DropdownMenu.Content>
						</DropdownMenu.Root>
					{/if}
				</div>
			</div>

			{#if heldGroup}
				{@const g = heldGroup}
				<!-- The held heading: a copy of the group's own (aria-hidden: the heading itself is in the grid), to fold it from here too. -->
				<!-- Keyed by group: the copy is drawn anew for each group it holds, so its count doesn't roll from the last group's to this one's as it changes hands. -->
				{#key g.key}
					<div class="dv-held" aria-hidden="true" data-testid="held-group">
						<div class="dv-grouprow" style:transform="translateY({held?.shift ?? 0}px)">
							<div class="dv-sticky dv-grouplabel" style:left="0px" style:min-width="{frozenWidth}px">
								{@render groupHeading(g, `held-group-${g.key}`)}
							</div>
						</div>
					</div>
				{/key}
			{/if}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="dv-body" bind:this={bodyEl} {@attach win.body} onpointerdown={cellDown} ondblclick={cellDouble} oncontextmenu={cellMenu}>
				{#if win.range.top}<div class="dv-gap" style:height="{win.range.top}px" aria-hidden="true"></div>{/if}
				<div class="dv-drawn" class:holds={!!hold} class:filling={vm.filling} style:top={hold ? `${hold.top}px` : undefined} style:bottom={hold ? `${hold.bottom}px` : undefined}>
					{#each win.drawn as p (p.key)}
						{#if 'gap' in p}<div class="dv-gap" style:height="{p.gap}px" aria-hidden="true"></div>
						{:else if p.item.kind === 'group'}
							{@const it = p.item}
							{@const g = it.g}
							<div class="dv-grouprow" data-testid="group-row" data-group-head={g.key} data-flip-key="group:{g.key}" {@attach win.on && win.measure(it.key)}>
								<div class="dv-sticky dv-grouplabel" style:left="0px" style:min-width="{frozenWidth}px">
									{@render groupHeading(g, `group-${g.key}`)}
								</div>
							</div>
						{:else if p.item.kind === 'more'}
							{@const it = p.item}
							<!-- A row of the grid of its own, as New row is. -->
							<div class="dv-newline dv-moreline" role="row" data-testid="load-more-row" {@attach win.on && win.measure(it.key)}><div role="gridcell" class="dv-newcell"><span class="dv-sticky dv-newstick" style:left="0px"><LoadMore {vm} group={it.group} class="dv-newrow px-1.5" /></span></div></div>
						{:else}
							{@render row(p.item.id, p.item.gkey, p.key)}
						{/if}
					{/each}
				</div>
				{#if win.range.bottom}<div class="dv-gap" style:height="{win.range.bottom}px" aria-hidden="true"></div>{/if}
				{#if !(positional ? vm.order.length : vm.result.rows.length) && !vm.empty}
					<!-- As wide as the pane, not the columns, so it sits in the middle of what shows. A row and cell of the grid, which holds nothing else. -->
					<div class="dv-empty dv-sticky" role="row" style:left="0px" style:width="{measured}px"><div role="gridcell"><NoMatches {vm} /></div></div>
				{/if}
			</div>

			{#if vm.paged}
				<!-- The pending row each pending row copies (pendingFill). Its gutter is a plain cell: a row
				     header needs its text, and a row not yet fetched has none. -->
				<div class="dv-row dv-pending" style:display="none" aria-hidden="true" bind:this={pendingProto}>
					<div class="dv-sticky dv-gut" role="gridcell"></div>
					{#each shape as c, j (c.field.id)}
						<div role="gridcell" class="dv-cell" class:dv-sticky={c.frozen} class:lastfrozen={c.lastFrozen} style:left={c.frozen ? `${lefts[j]}px` : undefined}><Skeleton /></div>
					{/each}
					<div></div>
				</div>
			{/if}
			{#if positional || win.on}
				<!-- The light row each light row copies (lightFill): drawn here once so its cells carry the table's style.
				     Its gutter is a plain cell, as a pending row's is: it has no row number. -->
				<div class="dv-row dv-light" style:display="none" aria-hidden="true" bind:this={lightProto}>
					<div class="dv-sticky dv-gut" role="gridcell"></div>
					{#each shape as c, j (c.field.id)}
						<div class={lightClass[j]} style:left={c.frozen ? `${lefts[j]}px` : undefined}></div>
					{/each}
					<div></div>
				</div>
			{/if}
			{#if vm.source.addRow && !searchMissed(vm)}
				<!-- A row of the grid of its own, so the button sits in a cell (a grid holds only rows). -->
				<!-- A button of its own size (its fill on hover, not the row's), its + under the rows' boxes. -->
				<div class="dv-newline" role="row"><div role="gridcell" class="dv-newcell"><span class="dv-sticky dv-newstick" style:left="0px"><Button variant="ghost" size="sm" class="dv-newrow gap-1.5 px-1.5 font-normal text-muted-foreground" onclick={() => vm.addRow()} data-testid="new-row"><ParasolIcon name="lucide:plus" class="size-3.5" />{vm.empty ? 'Add' : 'New'} {vm.words.row}</Button></span></div></div>
			{/if}

			<!-- The calculations row is a row of the grid, so its buttons sit in cells a screen reader can reach.
			     Not under a paged source's rows unless it calculates: a calculation needs every row, and it holds those near the screen. -->
			{#if vm.canCalculate}
			<div class="dv-row dv-foot" role="row" style:grid-template-columns={tpl}>
				<div class="dv-sticky dv-gut" role="gridcell"></div>
				{#each shape as c, j (c.field.id)}
					<div class="dv-fcell" role="gridcell" class:dv-sticky={c.frozen} class:lastfrozen={c.lastFrozen && hasSummaries} style:left={c.frozen ? `${lefts[j]}px` : undefined}><SummaryCell {vm} field={c.field} /></div>
				{/each}
				<div role="gridcell"></div>
			</div>
			{/if}
			{#if colDrag && colDrag.at >= 0}<div class="dv-coldrop" style:left="{colDrag.x}px"></div>{/if}
			{#if rowDrag && rowDrag.at >= 0}<div class="dv-rowdrop" style:top="{rowDrag.y}px"></div>{/if}
		</div>
	</div>
</div>
<ScrollPopout {win} {vm} rowOf={(it) => (it.kind === 'row' ? it.id : undefined)} />
<!-- Edit property and the bulk bar's buttons open their editor here, wherever the view is placed. -->
<BulkEditor {vm} />

<style>
	/* The table holds the focus for its keys (data-focus-park: no ring of its own); the focused
	   value's frame and the selection show where the keys are (aria-activedescendant). */
	.dv-table {
		position: relative;
		height: 100%;
		min-height: 0;
		font-size: var(--parasol-type-body);
		/* Its own leading, not one inherited (1.45 × 14px is 20.3px): row heights are worked out from
		   this, and a fraction of a pixel per row puts the rules below off the pixel grid, drawn faint. */
		line-height: var(--parasol-leading-body);
	}
	/* No rubber band, only on an axis it scrolls (markScrolls): a table grown to its rows inside a
	   page that scrolls must not end the wheel there. */
	.dv-scroll:global([data-scrolls-y]) {
		overscroll-behavior-y: none;
	}
	.dv-scroll:global([data-scrolls-x]) {
		overscroll-behavior-x: none;
	}
	.dv-scroll {
		height: 100%;
		overflow: auto;
		/* Clear of the sticky header and summary rows, and at the end a little room for an editor's shadow. */
		/* The header row's height: a finger's target where the pointer is one. */
		--headh: max(var(--parasol-space-9), var(--parasol-finger, 0px));
		scroll-padding-top: var(--headh);
		scroll-padding-bottom: var(--headh);
		scroll-padding-right: var(--parasol-space-2);
	}
	.dv-inner {
		position: relative;
		min-height: 100%;
		display: flex;
		flex-direction: column;
	}
	.dv-row {
		display: grid;
		border-bottom: 1px solid var(--border-subtle);
	}
	/* Layers: values (auto) < a selected range (1) < a value being typed into (2) < frozen columns (3)
	   < the gutter, a frozen cell with the fill handle or being typed into (4) < summaries and the held
	   group heading (5) < the header (6).
	   A frozen cell is opaque and above everything that scrolls under it: the selection frame, the fill
	   handle and the editor of a scrolled value go under it, not over it. */
	.dv-sticky {
		position: sticky;
		z-index: 3;
		background: var(--parasol-sticky-fill, var(--background));
	}
	/* A body row's rule is drawn by its cells, not the row, so a frozen cell covers all of a selection
	   frame that has scrolled under it. */
	.dv-body .dv-row {
		border-bottom: 0;
		/* The grid's columns and a row's least height (a line and its rule), from the table (--dv-cols,
		   --rowh): one value for every row, not an inline style on each one. */
		grid-template-columns: var(--dv-cols);
		min-height: calc(var(--rowh) + 1px);
	}
	/* Off screen, a still row's cells aren't styled or laid out until it scrolls near: a change to
	   the whole page (the drag cursor on <html>) or a moved row costs the rows on screen, not all. */
	.dv-body .dv-row.still {
		content-visibility: auto;
		contain-intrinsic-size: auto var(--rowh);
	}
	.dv-body .dv-row > * {
		border-bottom: 1px solid var(--border-subtle);
	}
	/* Row style other than Lines keeps the rule's room, drawn clear, so rows are as tall as with lines. */
	.dv-table.norules .dv-body .dv-row > * {
		border-bottom-color: transparent;
	}
	/* Alternating colors: every other row is tinted on the row itself, and its opaque frozen cells and gutter take the same fill, so a cell's own state (a selected range) still draws over it. A selected or open row keeps its own tint. */
	.dv-table.striped .dv-body .dv-row.odd:not(.selected):not(.opened) {
		--parasol-sticky-fill: color-mix(in oklab, var(--foreground) var(--parasol-stripe-mix, 4%), var(--background));
		background: var(--parasol-sticky-fill);
	}
	/* The frozen columns' edge: at rest just the column's own rule, as any other. Scrolled sideways,
	   a soft shade falls from it over the values passing under. Each cell draws its slice as a flat
	   gradient down to its own bottom rule, so the slices meet in one unbroken strip (a blurred
	   shadow per cell fades at each cell's ends and leaves a gap at every row rule). It's the cell's
	   ::before: its ::after is the selection frame, and one pseudo-element doing both left a frozen
	   value's frame 8px wide and see-through (a stray bar at the cell's edge, no frame round it).
	   Not drawn at all until scrolled: kept at opacity 0, Chrome painted it solid black in some rows
	   after a theme change (Dark to Light) until the pointer passed over them. */
	.lastfrozen::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: -1px;
		left: calc(100% + 1px);
		width: var(--parasol-space-2);
		background: linear-gradient(to right, var(--parasol-edge-shade), transparent);
		pointer-events: none;
		display: none;
		opacity: 0;
		transition:
			opacity var(--parasol-duration-fast) ease-out,
			display var(--parasol-duration-fast) allow-discrete;
	}
	.scrolledx .lastfrozen::before {
		display: block;
		opacity: 1;
		@starting-style {
			opacity: 0;
		}
	}
	/* A dark theme has no shade to cast: its frozen edge is the rule alone. */
	:global(.dark-mode) .lastfrozen::before {
		display: none;
	}
	/* With Vertical lines off, the frozen columns' edge keeps its rule, so it still reads where they end. */
	.dv-table.nolines .dv-hcell.lastfrozen,
	.dv-table.nolines .dv-cell.lastfrozen {
		border-inline-end-color: var(--border-subtle);
	}
	.dv-gut {
		left: 0;
		z-index: 4;
	}

	/* Header and footer */
	.dv-headrow {
		position: sticky;
		top: 0;
		/* Over the held group heading (5) that slides up under it. */
		z-index: 6;
		height: var(--headh);
		background: var(--parasol-sticky-fill, var(--background));
	}
	.dv-headrow > * {
		background: var(--background);
	}
	.dv-hcell {
		border-inline-end: 1px solid var(--border-subtle);
		min-width: 0;
	}
	.dv-cell.lifted > :global(*),
	.dv-hcell.dragging > :global(*) {
		opacity: 0.45;
	}
	/* Its track can run on to the pane's edge (rule 78); the button stays at the start of it. */
	.dv-addcol {
		display: flex;
		align-items: center;
		padding-inline: var(--parasol-space-2);
		border: 0;
	}
	.dv-all {
		display: grid;
		place-items: center;
		/* The grip's width and inset in the rows below (RowGutter), so this box sits over theirs. */
		padding-inline-start: calc(var(--parasol-space-4) + var(--parasol-space-0-5));
	}
	/* Ticked when every row is selected, a dash when some are (aria mixed), as the rows' own boxes. */
	.dv-allbox {
		display: grid;
		place-items: center;
		color: var(--primary-foreground);
		width: var(--parasol-space-4);
		height: var(--parasol-space-4);
		border-radius: var(--parasol-radius-4);
		border: 1px solid var(--control-border);
	}
	/* Under a finger the whole corner is its target: the gutter's width by the header's height. */
	@media (pointer: coarse) {
		.dv-allbox::after {
			content: '';
			position: absolute;
			inset: 0;
		}
	}
	.dv-allbox svg {
		width: var(--parasol-space-3);
	}
	.dv-allbox.on {
		background: var(--primary);
		border-color: var(--primary);
	}
	.dv-foot {
		position: sticky;
		bottom: 0;
		z-index: 5;
		/* --parasol-footer-h (34px, the compact row's height, whatever the density), shared with a page's
		   status bar so a table beside a page lines up with it. */
		height: var(--parasol-footer-h);
		box-sizing: border-box;
		margin-top: auto;
		border-top: 1px solid var(--border-subtle);
		border-bottom: 0;
		background: var(--parasol-sticky-fill, var(--background));
	}
	.dv-foot > * {
		background: var(--background);
	}
	.dv-fcell {
		min-width: 0;
	}

	/* Body */
	.dv-body {
		user-select: none;
	}
	.dv-drawn.holds {
		position: sticky;
	}
	/* Rows going in above the screen move the layer, not repaint every row. A layer by opacity, not
	   transform: a transform would make it the frame of a row's fixed elements (an open picker) while
	   rows come, and they'd jump when it ends. */
	.dv-drawn.filling {
		will-change: opacity;
	}
	.dv-row.selected > :global(*) {
		background: color-mix(in oklab, var(--parasol-selected-hue, var(--primary)) var(--parasol-selected-mix, 9%), var(--background));
	}
	/* The open row (its page is showing), not selected: a lighter tint, as the list and gallery mark it. */
	.dv-row.opened:not(.selected) > :global(*) {
		background: color-mix(in oklab, var(--primary) var(--parasol-opened-mix, 5%), var(--background));
	}
	/* Faded rows fade what's in their cells, not the row: a see-through row would let scrolled values
	   show through its frozen cells, and its own layer would put it under a frame from the row above. */
	/* A parent the filters leave out, shown for a sub-item that passes: greyed, less than a hidden row so its text stays readable. */
	.dv-row.dimrow > :global(*) > :global(*) {
		opacity: var(--parasol-dim-row-opacity);
	}
	.dv-row.hiddenrow > :global(*) > :global(*) {
		opacity: 0.55;
	}
	.dv-row.moving > :global(*) > :global(*) {
		opacity: 0.4;
	}
	/* Rows open with a click on them (ViewHost's `open="row"`). */
	.rowopens .dv-cell {
		cursor: pointer;
	}
	.dv-cell {
		position: relative;
		display: flex;
		align-items: flex-start;
		min-width: 0;
		padding: 0 var(--parasol-space-2);
		border-inline-end: 1px solid var(--border-subtle);
	}
	/* A light row's value (a row waiting its turn to draw full): plain text, one line unless its column wraps. */
	.dv-light-cell {
		display: block;
		/* As tall as a full cell: the value's box and the rule under it. */
		height: calc(var(--rowh) + 1px);
		line-height: var(--rowh);
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.dv-light-cell.end {
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	/* A wrapped column's light value wraps as the full one does, so the row is as tall as it will be. */
	.dv-light-cell.wrap {
		height: auto;
		line-height: var(--parasol-leading-body);
		padding-block: calc((var(--rowh) - var(--parasol-leading-body)) / 2);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.dv-row.dimrow > .dv-light-cell {
		color: color-mix(in oklab, currentColor calc(var(--parasol-dim-row-opacity) * 100%), transparent);
	}
	.dv-row.hiddenrow > .dv-light-cell {
		color: color-mix(in oklab, currentColor 55%, transparent);
	}
	/* A row a paged source hasn't fetched yet: its bars sit in the middle of the row, as text would. */
	.dv-pending .dv-cell {
		align-items: center;
	}
	/* Layout settings: Vertical lines off. The rows' rules stay. */
	.dv-table.nolines .dv-hcell,
	.dv-table.nolines .dv-cell {
		border-inline-end-color: transparent;
	}
	.dv-cell.dv-sticky {
		position: sticky;
	}
	/* The title column is medium weight, shown or typed, as titles are in every layout (ItemTitle). */
	.dv-cell.primary {
		font-weight: 500;
	}
	/* A value sits in a box one row high at the top of its cell, so in a row a long value has grown, every value still lines up with the first line. */
	.dv-val {
		display: flex;
		align-items: center;
		flex: 1;
		min-width: 0;
		height: var(--rowh);
	}
	.dv-cell.wrap > .dv-val {
		height: auto;
		align-items: flex-start;
		/* A wrapped value's first line sits where a one-line value does. */
		padding-block: calc((var(--rowh) - var(--parasol-leading-body)) / 2);
	}
	/* A wrapped value being typed into: the editor takes the value's place in the row, with
	   its lines where the value's were, so the row keeps the height of what's typed. Nothing moves
	   when the edit starts or ends, and the row grows and shrinks with the typing. */
	.dv-cell.wrap {
		--parasol-edit-pad-y: calc((var(--rowh) - var(--parasol-leading-body)) / 2);
	}
	.dv-cell.wrap.editing:has(> :global(textarea.dv-edit)) > .dv-val {
		display: none;
	}
	.dv-cell.wrap.editing > :global(textarea.dv-edit) {
		position: relative;
		inset: auto;
		flex: 1;
		align-self: stretch;
		width: auto;
		min-width: 0;
		min-height: 0;
		margin-inline: calc(-1 * var(--parasol-space-2));
	}
	.dv-cell.end > .dv-val {
		justify-content: flex-end;
	}
	.dv-val > :global(.dv-text),
	.dv-val > :global(.dv-link),
	.dv-val > :global(.dv-tags) {
		flex: 1;
	}
	.dv-cell.in:not(.dv-sticky) {
		z-index: 1;
	}
	.dv-cell.dv-sticky.hasfill {
		z-index: 4;
	}
	.dv-cell.in {
		background: color-mix(in oklab, var(--primary) 10%, var(--background));
	}
	/* The selection frame lies inside the range's cells, within the rules round it, so every edge is
	   2px of frame beside one rule. It used to reach out over the rules above and to the left: there
	   the header or a frozen column covered its outer pixel (1px edges on the first row and next to
	   the title, 2px below and to the right), and elsewhere those two edges hid their rule while the
	   other two had theirs beside them. */
	.dv-cell.in::after {
		content: '';
		position: absolute;
		inset: 0;
		pointer-events: none;
		border: 0 solid var(--primary);
		z-index: 2;
	}
	.dv-cell.t::after {
		border-top-width: 2px;
	}
	.dv-cell.b::after {
		border-bottom-width: 2px;
	}
	.dv-cell.l::after {
		border-left-width: 2px;
	}
	.dv-cell.r::after {
		border-right-width: 2px;
	}
	/* The title's Open button shows while the pointer is on the title, over the end of its text. 24px
	   tall (the smallest target, WCAG 2.5.8), so it's easy to hit. */
	.dv-cell :global(.dv-open) {
		position: absolute;
		right: var(--parasol-space-1-5);
		/* Centred on the first line, so it sits by the title's start in a row grown by a long value. */
		top: calc(var(--rowh) / 2);
		translate: 0 -50%;
		opacity: 0;
		pointer-events: none;
	}
	/* A solid face (the outline Button's is see-through in dark themes), so the title under it doesn't show through. */
	.dv-cell :global(.dv-open.dv-open) {
		background: var(--background);
	}
	@media (hover: hover) {
		.dv-cell :global(.dv-open.dv-open:hover) {
			background: color-mix(in oklab, var(--foreground) 8%, var(--background));
		}
	}
	.dv-cell:hover :global(.dv-open),
	.dv-cell :global(.dv-open:focus-visible) {
		opacity: 1;
		pointer-events: auto;
	}
	/* A device that can't hover (a phone, a tablet) has no way to bring it up, so it always shows, in
	   the row after the title rather than over it, so the title wraps before it. */
	@media (hover: none) {
		.dv-cell :global(.dv-open) {
			position: relative;
			right: auto;
			left: auto;
			flex-shrink: 0;
			margin-inline-start: var(--parasol-space-1-5);
			/* Drawn small, so the title keeps its room; a finger's target reaches past it. */
			min-width: var(--parasol-space-6);
			opacity: 1;
			pointer-events: auto;
		}
		.dv-cell :global(.dv-open::after) {
			content: '';
			position: absolute;
			inset: 50% auto auto 50%;
			width: var(--parasol-finger, 100%);
			height: var(--parasol-finger, 100%);
			translate: -50% -50%;
		}
	}
	/* A value's copy button: over the end of the value, centred on its first line, as the title's Open
	   button is; the cell doesn't move when it shows. The focused cell's shows while the table has focus. */
	.dv-copy {
		position: absolute;
		right: var(--parasol-space-1-5);
		top: calc(var(--rowh) / 2);
		translate: 0 -50%;
		z-index: 3;
		display: flex;
	}
	/* On a value aligned to the end (a number) the button sits at the start side, so it doesn't cover the value. */
	.dv-copy.end,
	.dv-cell.end :global(.dv-open) {
		right: auto;
		left: var(--parasol-space-1-5);
	}
	.dv-copy.focus {
		opacity: 0;
		pointer-events: none;
	}
	/* focus-ok: the :focus-within rule below shows it too. Only with a pointer that hovers: iPhone's Safari spends a first tap on showing what :hover reveals. */
	@media (hover: hover) {
		.dv-cell:hover > .dv-copy.focus {
			opacity: 1;
			pointer-events: auto;
		}
	}
	.dv-table:focus-within .dv-copy.focus,
	.dv-copy:has(:global([data-copy-morph='copied'])) {
		opacity: 1;
		pointer-events: auto;
	}
	/* A field's rounded rectangle (`rounded-lg`, --radius-lg), not an action pill, as Notion's. */
	.dv-copy :global(.dv-copy-button.dv-copy-button) {
		background: var(--background);
	}
	@media (hover: hover) {
		.dv-copy :global(.dv-copy-button.dv-copy-button:hover) {
			background: color-mix(in oklab, var(--foreground) 8%, var(--background));
		}
	}
	.dv-cell.editing {
		z-index: 2;
		overflow: visible;
	}
	/* The editor lifts out as its own card: the selection's blue frame doesn't also ring it. */
	.dv-cell.in.editing::after {
		display: none;
	}
	.dv-cell.dv-sticky.editing {
		z-index: 4;
	}
	.dv-typed {
		position: absolute;
		top: 0;
		right: 0;
		width: 0;
		height: 0;
		border-top: 7px solid var(--parasol-hue-amber);
		border-left: 7px solid transparent;
	}
	/* A round knob, as the slider thumb and the XY pad's, with a 24px hit area around it (rule 44). */
	.dv-fill {
		position: absolute;
		right: -5px;
		bottom: -5px;
		width: calc(var(--parasol-space-2) + 1px);
		height: calc(var(--parasol-space-2) + 1px);
		border-radius: var(--parasol-radius-full);
		background: var(--primary);
		border: 2px solid var(--background);
		cursor: ns-resize;
		z-index: 4;
	}
	.dv-fill::after {
		content: '';
		position: absolute;
		inset: calc((100% - var(--parasol-space-6)) / 2);
		border-radius: var(--parasol-radius-full);
	}

	/* Groups, empty, new row */
	/* The held heading takes no room: it hangs from under the header, opaque across the row, over
	   the rows passing beneath (and their frozen cells and gutter), under the header. */
	.dv-held {
		position: sticky;
		top: var(--headh);
		z-index: 5;
		height: 0;
	}
	.dv-held > .dv-grouprow {
		background: var(--parasol-sticky-fill, var(--background));
	}
	.dv-grouprow {
		height: var(--grouph);
		display: flex;
		align-items: flex-end;
		padding-bottom: var(--parasol-space-1);
		border-bottom: 1px solid var(--border-subtle);
	}
	/* The label covers the frozen columns' width down over the row's rule, opaque, so a frame or fill
	   handle from a row next to it that has scrolled under the frozen columns doesn't show there. */
	.dv-grouplabel {
		align-self: stretch;
		display: flex;
		align-items: flex-end;
		/* Its chevron is in the boxes' column (RowGutter), less the fold button's own padding and border.
		   With a bare gutter, at the first column's text. */
		padding-inline-start: calc(var(--parasol-gutter) - var(--parasol-space-1));
		padding-bottom: var(--parasol-space-1);
		margin-bottom: calc(-1 * var(--parasol-space-1) - 1px);
		border-bottom: 1px solid var(--border-subtle);
	}
	.baregut .dv-grouplabel {
		padding-inline-start: var(--parasol-space-2);
	}
	.dv-empty {
		background: transparent;
	}
	/* No rule under it: the calculations row's own top rule is the line (one line, not two). */
	.dv-newcell {
		display: flex;
		align-items: center;
		/* 34px, the compact row's height, as the calculations row. */
		height: max(calc(var(--parasol-space-8) + var(--parasol-space-0-5)), var(--parasol-finger, 0px));
	}
	.dv-moreline > .dv-newcell {
		height: var(--moreh);
	}
	/* The + is centred where the rows' boxes are (RowGutter: the grip's 18px, then the box centred
	   in the rest of the 50px gutter, so at 34px): 34 − 7 (half the icon) − 6 (the button's padding). */
	.dv-newstick {
		padding-inline-start: 21px;
		background: transparent;
	}

	/* Drop lines */
	.dv-coldrop {
		position: absolute;
		top: 0;
		bottom: 0;
		width: var(--parasol-space-0-5);
		margin-left: -1px;
		background: var(--primary);
		z-index: 8;
		pointer-events: none;
	}
	.dv-rowdrop {
		position: absolute;
		left: 0;
		right: 0;
		height: var(--parasol-space-0-5);
		margin-top: -1px;
		background: var(--primary);
		z-index: 8;
		pointer-events: none;
	}
</style>
