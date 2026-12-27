/**
 * A person's place in each view, kept while another view is shown (ViewHost's `ViewPlaces`): what
 * was scrolled to, what was selected, the month a calendar was on. Coming back to a view puts it
 * back before its first paint, as going back to a page does in a browser.
 *
 * Kept in memory only, by source (weakly) and view id, and only as names: the row at the top of
 * each thing that scrolls and how far it was from that thing's top, never a drawn row, a model or
 * a scroll position in px. Rows may have been added, sorted or removed above it: the row is found
 * where it is now, else the nearest of its neighbors that's left. A view arranged another way
 * since (`arrangementOf`), or with none of those rows left, starts as a new one does.
 *
 * A layout says what of it scrolls, as it's made, and marks the element:
 *
 *   const place = keepPlace(() => vm, 'list', () => ({ win, keys: (id, group) => [`${group}\0${id}`] }))
 *   <div {@attach place}>
 *
 * The function is called again as the view is left, when the layout is still drawn but its `vm` is
 * already the next view's: it goes by the element, its own state and what it's given here, not `vm`.
 */
import { tick, untrack } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import type { RowWindow } from '@parasolui/ui/list'
import type { CellRef, DataSource } from '../core/model'
import { pendingRowAt } from '../core/paged'
import type { ViewModel } from '../view-model.svelte'
import { isPaged } from '../sources/paged.svelte'

/** How many rows on each side of the one at the top are remembered, for when it's gone. */
const NEAR = 5
/** The views a source's places are kept for: the last ones left. */
const MOST = 50
/** How many frames in a row nothing moves in before the place is let go of. */
const STILL = 8
/** The longest it's held once it's there, ms: what keeps changing by itself (an app's own animation) must not hold it for good. */
const LONGEST = 2000

/** Where something that scrolls was: the item at its top. */
type Spot = {
	/** The row (or a calendar's day) at the top, '' for a group's heading. */
	id: string
	/** The group it was in (a row can show in several), or whose heading it is. */
	group: string
	/** How far below the scroller's top (and, for a layout that scrolls both ways by its items, its left) the item started, px. */
	x: number
	y: number
	/** Its position in the view, for a source that holds only some of its rows; -1 for one that holds them all. */
	at: number
	/** The rows around it, the nearest first. Null when it's the scroll itself that's kept (`x`, `y`). */
	near: string[] | null
	/** How tall the rows came out, for the window that draws them again: a few numbers. */
	tall?: Win['averages']
	/** For columns that scroll together, where each one was: they come back as level as they were. */
	level?: Level[]
}
/**
 * Where a column was: its first drawn item, how far below the scroller's top that was, how much of
 * the column was above it, not drawn (and the px between that and it), and how many items were
 * drawn. The column starts there. `shown` is the first item on the screen (the last drawn, for a
 * column that had ended above it): the column is held by that one, `shownY` px down.
 */
type Level = { group: string; id: string; y: number; above: number; gap: number; drawn: number; shown: string; shownY: number }
/** A press of Load more, by the group and sub-group it was in. */
type Press = [group?: string, subgroup?: string]
type Picked = { rows: string[]; all: boolean; except: ReadonlySet<string>; rowAnchor: string | null; anchor: CellRef | null; focus: CellRef | null }
type Place = {
	arrangement: string
	/** The row that was open: another one open on the way back wins over the place. */
	opened: string | null
	spots: Map<string, Spot>
	notes: Map<string, string>
	picked: Picked | null
	/** The rows whose sub-items showed, and each press of Load more: without them the row at the top may not be in the view. */
	unfolded: string[]
	loaded: Press[]
}

type Win = Pick<RowWindow<{ key: string }>, 'toKey' | 'keyIndex' | 'at' | 'count' | 'element' | 'measureNow' | 'averages' | 'startLike' | 'putAt'>
/** The keys a window might draw a row by in a group (null: in any), the likeliest first; with no id, the group's heading's. */
type Keys = (id: string, group: string | null) => (string | undefined)[]
type How = {
	/** The attribute with an item's id. Null for something with no items to go by: its scroll is kept in px. */
	by?: string | null
	/** Its groups' headings, as a selector. */
	heads?: string
	/** The group an item is in, or whose heading it is, when its own attributes don't say. */
	group?: (el: HTMLElement) => string
	/** How much of its top something that stays there covers (a header), px. */
	under?: () => number
	/** What draws only the items near the screen. */
	win?: Win
	keys?: Keys
	/** Where an item is among what scrolls, px, for a layout that moves its items there; it's kept both ways. */
	at?: (el: HTMLElement) => { x: number; y: number }
}

/** A model on its way back to its view's place. */
type Coming = { place: Place; going: number; wins: Map<string, Windows>; pick: boolean; stop: Set<() => void> }
const coming = new WeakMap<ViewModel, Coming>()
/** How each drawn layout reads its spots and notes, by model. */
const readers = new WeakMap<ViewModel, { spots: Map<string, () => Spot | null>; notes: Map<string, () => string> }>()
const readersOf = (vm: ViewModel) => {
	let r = readers.get(vm)
	if (!r) readers.set(vm, (r = { spots: new Map(), notes: new Map() }))
	return r
}

/** The presses of Load more in a view, under the arrangement they were made in (as ViewModel counts them: another starts from its limit). */
const loads = new WeakMap<ViewModel, { for: string; presses: Press[] }>()
/** Load more, remembered for when the view is come back to. */
export function loadMore(vm: ViewModel, ...press: Press): void {
	const was = loads.get(vm)
	const now = vm.arrangement
	loads.set(vm, { for: now, presses: was?.for === now ? [...was.presses, press] : [press] })
	vm.loadMore(...press)
}

/** A model's way back, until it's there. Arranged another way before it was (its rows still on their way), it has none. */
function comingOf(vm: ViewModel): Coming | undefined {
	const c = coming.get(vm)
	if (!c || untrack(() => arrangementOf(vm)) === c.place.arrangement) return c
	coming.delete(vm)
	return undefined
}

/** Whether a view is being put back where it was: what a layout does as it opens (scroll to today) or as it's scrolled (its popout) waits. */
export const comingBack = (vm: ViewModel): boolean => !!comingOf(vm)

/** What decides which rows a view shows, in what order and laid out how. Not its look: a column's width changes no one's place. */
function arrangementOf(vm: ViewModel): string {
	const v = vm.view
	const rule = (g: typeof v.group) => g && [g.field, g.order]
	return JSON.stringify([v.kind, v.sorts, v.filters, v.match, v.quickFilters, v.scope, v.search, v.page, rule(v.group), v.kind === 'board' && rule(v.subgroup ?? null), v.kind === 'calendar' && v.calendar, v.kind === 'graph' && v.graph?.field])
}

/** A cell's own copy: the selection's is state of the model it's in. */
const plain = (cell: CellRef | null) => cell && { ...cell }

/** Whether a source that fetches its rows has answered for what the view shows now (asked a moment after the view reads them). */
function answered(vm: ViewModel): boolean {
	const s = vm.source
	if (!isPaged(s)) return true
	return vm.arranges ? (s as { arrangedFresh?: boolean }).arrangedFresh !== false : !s.stale && s.total !== null
}

/** The places left in each view, by source: ViewHost has one, for as long as it's drawn. */
export class ViewPlaces {
	#by = new WeakMap<DataSource, Map<string, Place>>()

	/** Notes where `vm` is, as another takes its place: call while it's still drawn. `source` is the app's own (a model may wrap it). */
	leave(source: DataSource, vm: ViewModel) {
		const drawn = readers.get(vm)
		const was = coming.get(vm)
		// Not drawn yet (its rows are on their way): its place is still the one before.
		if (!drawn) return
		let views = this.#by.get(source)
		if (!views) this.#by.set(source, (views = new Map()))
		const spots = new Map<string, Spot>()
		for (const [name, read] of drawn.spots) {
			const s = read()
			if (s) spots.set(name, s)
		}
		const notes = new Map([...drawn.notes].map(([name, read]) => [name, read()]))
		const { sel } = vm
		const picked = was?.pick ? was.place.picked : sel.all || sel.rows.length || sel.anchor ? { rows: sel.all ? [] : sel.rows, all: sel.all, except: sel.except, rowAnchor: sel.rowAnchor, anchor: plain(sel.anchor), focus: plain(sel.focus) } : null
		const unfolded = [...vm.openRows]
		const more = loads.get(vm)
		const loaded = more?.for === vm.arrangement ? more.presses : []
		views.delete(vm.view.id)
		if (!spots.size && !notes.size && !picked && !unfolded.length && !loaded.length) return
		views.set(vm.view.id, { arrangement: arrangementOf(vm), opened: vm.opened, spots, notes, picked, unfolded, loaded })
		if (views.size > MOST) views.delete(views.keys().next().value!)
	}

	/** Puts a new model back where its view was left: call before it's drawn. `opening` is a row the app is about to open. */
	back(source: DataSource, vm: ViewModel, opening: string | null) {
		const place = this.#by.get(source)?.get(vm.view.id)
		if (!place || place.arrangement !== arrangementOf(vm)) return
		// A row opened since (from another view, a link) is what the person is on now.
		const open = opening ?? vm.opened
		if (open && open !== place.opened) return
		for (const id of place.unfolded) vm.openRows.add(id)
		for (const press of place.loaded) loadMore(vm, ...press)
		const c: Coming = { place, going: 0, wins: new Map(), pick: !!place.picked, stop: new Set() }
		coming.set(vm, c)
		// A source that fetches its rows has another view's until it answers: its rows are selected then.
		if (!isPaged(vm.source)) pickAgain(vm, c)
	}
}

/** Selects what was selected; ViewModel.sync drops what's no longer in the view. */
function pickAgain(vm: ViewModel, c: Coming) {
	const p = c.place.picked
	if (!c.pick || !p) return
	c.pick = false
	const { sel } = vm
	if (sel.all || sel.rows.length || sel.anchor) return
	if (p.all) {
		sel.selectAllRows()
		if (sel.all) sel.except = p.except
	} else sel.rows = p.rows
	sel.rowAnchor = p.rowAnchor
	sel.anchor = plain(p.anchor)
	sel.focus = plain(p.focus)
}

/** Something a layout keeps in its own words (the day a calendar is on). Gives what it was when the view is come back to, else null. Call as the layout is made. */
export function keepNote(model: () => ViewModel, name: string, read: () => string): string | null {
	const vm = untrack(model)
	readersOf(vm).notes.set(name, read)
	return comingOf(vm)?.place.notes.get(name) ?? null
}

/**
 * A window that draws part of what scrolls as `name` (one column of a masonry gallery): call as
 * it's made. `beside` gives the key it has level with a row, which may be another window's: it
 * starts there, as the others do, so none is drawn first for another place. `column` holds its
 * items, after the element they start at (`.dv-origin`).
 */
export function joinPlace(model: () => ViewModel, name: string, win: Win, keys: Keys, column: () => HTMLElement | undefined, beside?: (id: string) => string | undefined): void {
	const vm = untrack(model)
	const c = comingOf(vm)
	if (!c) return
	c.wins.set(name, [...(c.wins.get(name) ?? []), { win, keys, start: () => column()?.querySelector<HTMLElement>(':scope > .dv-origin') }])
	const spot = c.place.spots.get(name)
	if (!spot?.near) return
	untrack(() => {
		for (const l of spot.level ?? []) {
			const own = columnOf([{ win, keys }], l.id, l.group)
			if (!own) continue
			win.putAt(own.key, () => l.above, l.drawn)
			return win.toKey(own.key, -l.y)
		}
		if (beside) {
			const id = rowNow(vm, spot, (id) => beside(id) !== undefined)
			const key = id ? beside(id) : undefined
			if (key !== undefined) win.toKey(key, -spot.y)
		}
	})
}

/** Keeps what `name` scrolls to in a view, and puts it back. Call as the layout is made, after its window; the attachment goes on the element that scrolls, after the window's. */
export function keepPlace(model: () => ViewModel, name: string, how: () => How): Attachment<HTMLElement> {
	const vm = untrack(model)
	const c = comingOf(vm)
	const spot = c?.place.spots.get(name) ?? null
	// Its window starts there, so the rows at the top of the view are never drawn first.
	if (spot?.near)
		untrack(() => {
			if (spot.tall) how().win?.startLike(spot.tall)
			go(vm, spot, wins(how(), c!, name))
		})
	return (sc) =>
		untrack(() => {
			const bring = c && comingOf(vm) === c ? new Bring(vm, c, sc, name, how, spot) : null
			const read = () => (bring && !bring.there ? spot : spotIn(vm, sc, how()))
			const { spots } = readersOf(vm)
			spots.set(name, read)
			return () => {
				bring?.stop()
				if (spots.get(name) === read) spots.delete(name)
			}
		})
}

/** `start`: the element a column that scrolls with others starts at. */
type Windows = { win: Win; keys: Keys; start?: () => HTMLElement | undefined | null }[]
const wins = (how: How, c: Coming, name: string): Windows => (how.win && how.keys ? [{ win: how.win, keys: how.keys }] : (c.wins.get(name) ?? []))
/** The window with a row, and its key there: in its group, else in any. */
function drawnBy(ws: Windows, id: string, group: string): [Win, string] | null {
	for (const g of id ? [group, null] : [group])
		for (const { win, keys } of ws) for (const key of keys(id, g)) if (key !== undefined && win.keyIndex(key) >= 0) return [win, key]
	return null
}

/** The window with one of a column's items, and its key there: only in its own group, as the same row may show in another. */
function columnOf(ws: Windows, id: string, group: string): (Windows[number] & { key: string }) | null {
	for (const w of ws) for (const key of w.keys(id, group)) if (key !== undefined && w.win.keyIndex(key) >= 0) return { ...w, key }
	return null
}

/** The row to go by now: the one that was at the top, else the nearest to it still in the view; '' for the group's heading, null for none of them. */
function rowNow(vm: ViewModel, spot: Spot, has: (id: string) => boolean): string | null {
	if (spot.id && has(spot.id)) return spot.id
	// Over a source that holds only some rows, the one at its position: a stand-in for a row on its way, until that says whether the row is still there.
	const at = vm.positional && spot.at >= 0 && vm.order.length ? vm.order.at(Math.min(spot.at, vm.order.length - 1)) : undefined
	if (at !== undefined && vm.isPending(at)) return at
	if (!spot.id && spot.at < 0 && has('')) return ''
	return spot.near?.find(has) ?? at ?? (has('') ? '' : null)
}

/** Scrolls the window with the row to about where it was, which draws it; `ahead` as RowWindow.toKey's. */
function go(vm: ViewModel, spot: Spot, ws: Windows, ahead = false): void {
	const id = rowNow(vm, spot, (id) => !!drawnBy(ws, id, spot.group))
	const by = id === null ? null : drawnBy(ws, id, spot.group)
	if (by) by[0].toKey(by[1], -spot.y, ahead)
}

const groupOf = (el: HTMLElement) => el.dataset.group ?? el.dataset.groupHead ?? el.closest<HTMLElement>('[data-flip-key]')?.dataset.flipKey?.replace(/^\w+:/, '') ?? ''

/** Where an item is laid out, from the scroller's top left corner: not where a motion has it for now. */
function cornerOf(el: HTMLElement, sc: HTMLElement, how: How): { x: number; y: number } {
	if (how.at) {
		const { x, y } = how.at(el)
		return { x: x - sc.scrollLeft, y: y - sc.scrollTop }
	}
	const [x = 0, y = 0] = getComputedStyle(el).translate?.split(' ').map((v) => parseFloat(v) || 0) ?? []
	const [a, b] = [el.getBoundingClientRect(), sc.getBoundingClientRect()]
	return { x: a.left - b.left - x, y: a.top - b.top - y }
}

/** The spot a scroller is at now, null at its very start (where new rows above should show). */
function spotIn(vm: ViewModel, sc: HTMLElement, how: How): Spot | null {
	// Nothing to read (the app hid it).
	if (!sc.clientHeight || (!sc.scrollTop && !sc.scrollLeft)) return null
	const px: Spot = { id: '', group: '', x: sc.scrollLeft, y: -sc.scrollTop, at: -1, near: null }
	const by = how.by === undefined ? 'data-row-id' : how.by
	if (by === null || (!how.at && !sc.scrollTop)) return px
	const els = [...sc.querySelectorAll<HTMLElement>(how.heads ? `[${by}], ${how.heads}` : `[${by}]`)]
	let k = -1
	if (how.at) {
		// The nearest to the corner.
		let least = Infinity
		els.forEach((el, i) => {
			const { x, y } = cornerOf(el, sc, how)
			const d = Math.hypot(x, y)
			if (d < least) [least, k] = [d, i]
		})
	} else {
		const box = sc.getBoundingClientRect()
		const top = box.top + (how.under?.() ?? 0)
		const shows = (el: HTMLElement) => {
			const r = el.getBoundingClientRect()
			return r.bottom > top + 1 && r.top < box.bottom && r.height > 0
		}
		k = els.findIndex(shows)
		// A heading held at the top while its rows go by under it says nothing of where they are: the next to show does.
		const held = (i: number) => i >= 0 && !els[i].hasAttribute(by) && i + 1 < els.length && els[i + 1].getBoundingClientRect().top < els[i].getBoundingClientRect().bottom - 1
		while (held(k)) k = els.findIndex((el, i) => i > k && shows(el))
		// Past the last of them (a New button at the end): from the last.
		if (k < 0) k = els.length - 1
	}
	if (k < 0) return px
	const idOf = (el: HTMLElement | undefined) => el?.getAttribute(by) ?? ''
	const id = idOf(els[k])
	const isHere = (row: string) => !!row && !(vm.positional && vm.isPending(row))
	const near: string[] = []
	for (let d = 1; near.length < 2 * NEAR && (k + d < els.length || k - d >= 0); d++)
		for (const el of [els[k + d], els[k - d]]) if (isHere(idOf(el))) near.push(idOf(el))
	const at = vm.positional && id ? Math.max(pendingRowAt(id), vm.order.indexOf(id)) : -1
	const corner = cornerOf(els[k], sc, how)
	const spot: Spot = { id: isHere(id) ? id : '', group: (how.group ?? groupOf)(els[k]), x: how.at ? corner.x : sc.scrollLeft, y: corner.y, at, near, tall: how.win?.averages }
	if (!how.win && !how.at) spot.level = levelsIn(sc, how, by, sc.getBoundingClientRect().top + (how.under?.() ?? 0))
	return spot
}

/** Where each column was that goes past the scroller's top (`top`, on the screen): one that starts below it has nothing above it to guess the height of. */
function levelsIn(sc: HTMLElement, how: How, by: string, top: number): Level[] {
	const out: Level[] = []
	// Where a column's window starts it.
	for (const start of sc.querySelectorAll<HTMLElement>('.dv-origin')) {
		const column = start.parentElement!
		// The columns side by side with the one at the top: what holds them is as long as the longest.
		if (start.getBoundingClientRect().top >= top || column.parentElement!.getBoundingClientRect().bottom <= top) continue
		const items = [...column.querySelectorAll<HTMLElement>(`[${by}]`)]
		const el = items[0]
		if (!el) continue
		const { y } = cornerOf(el, sc, how)
		const down = y - cornerOf(start, sc, how).y
		let row: Element = el
		while (row.parentElement !== column) row = row.parentElement!
		const above = row.previousElementSibling === start ? 0 : row.previousElementSibling!.getBoundingClientRect().height
		const shown = items.find((x) => x.getBoundingClientRect().bottom > top + 1) ?? items[items.length - 1]
		out.push({ group: (how.group ?? groupOf)(el), id: el.getAttribute(by)!, y, above, gap: down - above, drawn: items.length, shown: shown.getAttribute(by)!, shownY: cornerOf(shown, sc, how).y })
	}
	return out
}

/**
 * Brings one scroller back to its spot and holds it there until nothing has moved for a few
 * frames: rows are drawn at a guessed height first and measured after, a gallery counts its columns
 * once it has a width, and a source may still be fetching the rows there. Each change is put right
 * in the frame it's made, before it's painted. Anyone else's scroll, a key or a press ends it.
 */
class Bring {
	/** Whether it's come to rest where it was, or there's nowhere left to go: from here its place is read from the screen. */
	there = false
	#over = false
	#mine: { x: number; y: number } | null = null
	#still = 0
	#told = false
	/** When it lets go, however much still changes. */
	#until = Infinity
	/** How often the columns were evened in this frame. */
	#evened = 0
	#frame = 0
	#watch: MutationObserver
	/** What it holds changing height with nothing written to it: rows off the screen (`content-visibility`), a picture. */
	#sizes: ResizeObserver
	#anchoring: string

	constructor(
		private vm: ViewModel,
		private c: Coming,
		private sc: HTMLElement,
		private name: string,
		private how: () => How,
		private spot: Spot | null,
	) {
		c.going++
		c.stop.add(this.#letGo)
		this.#anchoring = sc.style.overflowAnchor
		if (spot) sc.style.overflowAnchor = 'none'
		const changed = () => {
			this.#still = 0
			this.#put()
		}
		this.#sizes = new ResizeObserver(changed)
		const seen = new WeakSet<Element>()
		const size = () => {
			for (const el of sc.children) if (!seen.has(el)) (seen.add(el), this.#sizes.observe(el))
		}
		size()
		this.#watch = new MutationObserver(() => (size(), changed()))
		this.#watch.observe(sc, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] })
		for (const e of ['wheel', 'touchstart', 'pointerdown']) sc.addEventListener(e, this.#theirs, { passive: true })
		sc.addEventListener('scroll', this.#scrolled, { passive: true })
		document.addEventListener('keydown', this.#theirs, true)
		// Once the layout is drawn, still before it's painted: a window can't be told of heights as it's being drawn.
		if (!isPaged(vm.source)) return void queueMicrotask(this.#put)
		// A source that fetches is asked for this view's rows a moment after they're read: until then its rows are another view's.
		let asked = false
		void tick().then(() => ((asked = true), this.#put()))
		$effect(() => {
			void answered(vm)
			if (asked) untrack(this.#put)
		})
	}

	/** Lets go of the place: the person has moved on. */
	#theirs = () => {
		for (const stop of [...this.c.stop]) stop()
		if (coming.get(this.vm) === this.c) coming.delete(this.vm)
	}
	/** Scrolled by anyone else, or by the browser to keep to a list that got shorter. */
	#moved = () => {
		const { sc } = this
		const mine = this.#mine
		return !!mine && (Math.abs(sc.scrollTop - Math.min(mine.y, sc.scrollHeight - sc.clientHeight)) > 1 || Math.abs(sc.scrollLeft - Math.min(mine.x, sc.scrollWidth - sc.clientWidth)) > 1)
	}
	#scrolled = () => {
		if (this.#moved()) this.#theirs()
	}
	#letGo = () => {
		if (this.#over) return
		this.#over = this.there = true
		const { sc, c } = this
		this.#watch.disconnect()
		this.#sizes.disconnect()
		cancelAnimationFrame(this.#frame)
		for (const e of ['wheel', 'touchstart', 'pointerdown']) sc.removeEventListener(e, this.#theirs)
		sc.removeEventListener('scroll', this.#scrolled)
		document.removeEventListener('keydown', this.#theirs, true)
		if (this.spot && sc.style.overflowAnchor === 'none') sc.style.overflowAnchor = this.#anchoring
		c.stop.delete(this.#letGo)
		c.going--
	}
	stop() {
		this.#letGo()
		void tick().then(() => {
			// Gone for gray bars while its rows are fetched: the layout drawn once they're in takes the place up.
			if (!this.c.going && answered(this.vm) && coming.get(this.vm) === this.c) coming.delete(this.vm)
		})
	}

	#put = () => {
		if (this.#over) return
		const { vm, c, sc, spot } = this
		// The app scrolled it itself, or the view was arranged another way since: that wins.
		if (this.#moved() || comingOf(vm) !== c) return this.#theirs()
		const how = this.how()
		const top = sc.scrollTop
		const ws = spot?.near ? wins(how, c, this.name) : []
		// Rows just drawn take their own heights first, or the window would draw the ones here by the guess, only to draw others.
		let measured = false
		for (const { win } of ws) if (win.measureNow()) measured = true
		const el = spot && !measured && this.#find(how)
		if (spot && measured) {
			// Windows that share the scroll go by the scroller's own.
			go(vm, spot, ws, !!how.win)
			// Where the heights put it, once that's drawn.
			void tick().then(this.#put)
		} else if (spot && (el || !spot.near)) {
			const at = el ? cornerOf(el, sc, how) : { x: -sc.scrollLeft, y: -sc.scrollTop }
			const [x, y] = [how.at && el ? sc.scrollLeft + at.x - spot.x : spot.x, sc.scrollTop + at.y - spot.y]
			if (Math.abs(sc.scrollLeft - x) > 0.5) sc.scrollLeft = x
			if (Math.abs(top - y) > 0.5) sc.scrollTop = y
			// Not there yet, perhaps: more may be drawn above it now.
			if (sc.scrollTop !== top) this.#still = 0
			// The columns beside it go by guessed heights of their own.
			if (el && this.#evened < 4 && this.#even(ws, spot, how)) {
				this.#evened++
				measured = true
				void tick().then(this.#put)
			}
		} else if (spot) go(vm, spot, ws)
		// With nothing found yet, a window that starts there may still be about to scroll it.
		if (spot) this.#mine = el || !spot.near ? { x: sc.scrollLeft, y: sc.scrollTop } : null
		// Several windows go by this scroll: told now, they draw for it in this frame, not the next.
		// Once a frame: what they draw is measured only after, and may put the row elsewhere again.
		if (sc.scrollTop !== top && !this.#told && c.wins.has(this.name)) {
			this.#told = true
			sc.dispatchEvent(new Event('scroll'))
		}
		// Rows on their way: held until they're in.
		if (measured || !answered(vm) || (el && vm.positional && vm.isPending(el.dataset.rowId ?? ''))) return
		if (c.pick) pickAgain(vm, c)
		if (!this.there) this.#until = performance.now() + LONGEST
		this.there = true
		this.#frame ||= requestAnimationFrame(this.#next)
	}
	#next = () => {
		this.#frame = 0
		this.#told = false
		this.#evened = 0
		if (this.#still++ < STILL && performance.now() < this.#until) this.#put()
		else this.stop()
	}

	/** Puts each column back where it was beside the others, by the item that was on the screen, drawn or not; whether any had to move. */
	#even(ws: Windows, spot: Spot, how: How): boolean {
		let moved = false
		// Each column once, and not the one the scroll itself goes by: with another number of columns than
		// there were, two of the old ones can be in one now, and would pull it to and fro, further each time.
		const done = new Set<Win>()
		const by = columnOf(ws, spot.id, spot.group)?.win
		for (const l of spot.level ?? []) {
			const own = columnOf(ws, l.shown, l.group)
			const start = own?.start?.()
			if (!start || done.has(own!.win) || (own!.win === by && l.shown !== spot.id)) continue
			done.add(own!.win)
			const el = start.parentElement!.querySelector<HTMLElement>(`[${how.by ?? 'data-row-id'}="${CSS.escape(l.shown)}"]`)
			const to = el ? (now: number) => now + l.shownY - cornerOf(el, this.sc, how).y : () => l.shownY - l.gap - cornerOf(start, this.sc, how).y
			if (own!.win.putAt(own!.key, to)) moved = true
		}
		return moved
	}

	/** The item to go by, null until it's drawn (or when there's none). */
	#find(how: How): HTMLElement | null {
		const { sc, spot, vm, c } = this
		if (!spot?.near || how.by === null) return null
		const ws = wins(how, c, this.name)
		const drawn = (id: string) => {
			const els: Iterable<HTMLElement> = id ? sc.querySelectorAll<HTMLElement>(`[${how.by ?? 'data-row-id'}="${CSS.escape(id)}"]`) : how.heads ? sc.querySelectorAll<HTMLElement>(how.heads) : []
			const all = [...els]
			return all.find((e) => (how.group ?? groupOf)(e) === spot.group) ?? (id ? all[0] : undefined)
		}
		const id = rowNow(vm, spot, ws.length ? (id) => !!drawnBy(ws, id, spot.group) : (id) => !!drawn(id))
		return id === null ? null : (drawn(id) ?? null)
	}
}
