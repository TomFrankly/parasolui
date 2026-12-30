<!--
  The calendar view: a month of days, each row on the day of the view's date property (Layout
  settings → Show calendar by), running to its End date property when the view has one; or a week,
  three days or a day in hours (TimeGrid.svelte), rows with a time placed at it. Its bar: Today,
  ‹ ›, and Month / Week / 3 days / Day. Show weekends (Layout settings) leaves Saturdays and Sundays
  out of the month and the week. A day with more rows than room shows "+N more", which lists
  them all. On a narrow bar the span switcher hides its labels, the title shortens, the switcher
  becomes a menu, then Today becomes an icon (rule 58). A row opens the way rows open in every layout (a click; ⌘ or Shift selects), and, when
  the source can edit its date, drags to another day (the selected rows with it), its end moving
  with it. Read-only sources show the same calendar, with no dragging and no New. Rows take the
  theme's colour, or their option's hue with Color by (Layout settings). The properties the view
  shows (its Properties page; not the dates the calendar places it by) are a line under an event's
  title, as Notion's are, in the month, the All day strip and the hours' blocks tall enough. Every
  event in the month is then as tall, so they stay in rows, and the room a week has for them is
  measured from that height; with Title lines on Auto each title wraps as it needs (up to
  MAX_TITLE_LINES) and each lane is as tall as its tallest event. The sidebar (the bar's
  first button) lists every row by day; a click there goes to the row's day and selects it.
  The keys are the item layouts' (../parts/items.ts): arrows walk the rows as they're laid out (↓ is
  a week on in a month), the month following.
  On a phone (viewport.phone) seven days of bars don't fit, so the month is the days with a dot for
  each event, up to DOTS, and the picked day's events listed under it, with New for that day. The
  day picked is the calendar's own (`anchor`), so Day and Week open on it. The rest is the month's: the
  arrows walk the events (their day picked as they go), and an event opens, selects and drags to
  another day from the list; under a finger it opens on a tap, and a long press opens its menu or
  drags it. The sidebar covers the month there, and a pick in it goes back to the month.
-->
<script lang="ts">
	import { tick, untrack } from 'svelte'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Button } from '@parasolui/ui/button'
	import * as Popover from '@parasolui/ui/popover'
	import { markScrolls, SegmentedControl, shellTooltip } from '@parasolui/ui/desktop'
	import { dragFrom, holdsTouch, LIFTED } from '@parasolui/ui/drag'
	import { barEdges, fitBar } from '@parasolui/ui/toolbar'
	import { BreakText } from '@parasolui/ui/value'
	import { viewport } from '@parasolui/ui/viewport'
	import { addDays, dayDate, daysBetween, formatTime, todayKey } from '@parasolui/ui/date-picker'
	import type { ViewModel } from '../view-model.svelte'
	import { calendarOf } from '../core/view'
	import { dayOf, optionOf } from '../core/types'
	import { placeOf } from '../core/query'
	import { asHue } from '../hue'
	import BulkEditor from '../parts/BulkEditor.svelte'
	import ItemFields from '../parts/ItemFields.svelte'
	import ItemTitle from '../parts/ItemTitle.svelte'
	import RowIcon from '../parts/RowIcon.svelte'
	import { holdMenu, itemCopy, itemKey, menuItem, pickItem, tapOrHold } from '../parts/items'
	import { liftGhost } from '../parts/ghost'
	import { atMinutes, momentLike, atRow, MAX_TITLE_LINES, calendarArrow, columnReader, DateReads, eventsByDay, eventsByWeek, eventsIn, eventsNear, fitLanes, isWeekend, LANE_GAP, lanesThatCould, laneTops, layWeek, nextDay, shiftDate, shiftMinutes, stepAnchor, weeksFor, type Bar, type CalEvent, type CalSpan } from './place'
	import { keepBars, keepEvents, keepSame, perPlace, sameList } from './keep'
	import { KeptDates, KeptEvents } from './kept-dates'
	import TimeGrid from './TimeGrid.svelte'
	import { comingBack, keepNote, keepPlace } from '../parts/view-place.svelte'

	let { vm }: { vm: ViewModel } = $props()

	const cal = $derived(calendarOf(vm.view, vm.source.fields))
	const span = $derived(cal.span)
	/** A day in the month or week shown. */
	let anchor: string = $state(keepNote(() => vm, 'day', () => (anchor === todayKey() ? '' : anchor)) || todayKey())
	const month = $derived(anchor.slice(0, 7))
	const hours = $derived(span !== 'month')
	// A month's weeks by its first day, so another day of it picked works nothing out again.
	const from = $derived(hours ? anchor : `${month}-01`)
	const weeks = $derived(weeksFor(from, span, cal.weekStart, cal.weekends))
	const today = $derived(todayKey())
	/** The first and last day shown. */
	const shownSpan = $derived.by((): [string, string] | null => {
		const first = weeks[0]?.[0]
		const last = weeks.at(-1)?.at(-1)
		return first && last ? [first, last] : null
	})
	// The days shown, for a source that arranges: it's asked only for their rows (and the undated ones).
	$effect(() => {
		vm.dateSpan = shownSpan
	})

	// Events in the view's order: the days shown's (`events`), and every row's only for the sidebar.
	const dates = new DateReads()
	const kept = new KeptDates()
	const values = $derived(cal.field ? kept.read(vm.result.rows, vm.source, cal.field.id, cal.end?.id ?? null) : null)
	function eventsFor(span: readonly [string, string] | null): CalEvent[] {
		if (!values) return []
		dates.fit(values.rows.length)
		return eventsIn(values.rows, atRow(values), values.field, values.endField, span, dates)
	}
	// Each one that reads as it did is the one from before, and the list too when they all do (keep.ts):
	// a row added elsewhere, or one of these moved a day, draws only what it changed.
	let eventsWas: readonly CalEvent[] = []
	const [shownEvents, everyEvent] = [new KeptEvents(dates), new KeptEvents(dates)]
	const keptFor = (on: KeptEvents, span: readonly [string, string] | null) => {
		if (!values) return []
		dates.fit(values.rows.length)
		return on.read(values, span)
	}
	const events = $derived((eventsWas = keepEvents(eventsWas, shownSpan ? keptFor(shownEvents, shownSpan) : [])))
	const allEvents = $derived(keptFor(everyEvent, null))

	// A phone's month: a dot per event on its day, and the picked day's events in a list under it.
	const dots = $derived(!hours && viewport.phone)
	/** The most dots on a day. */
	const DOTS = 3
	/** How many of a day's events the list draws, and how many more Show more adds. */
	const LISTED = 50
	const byDay = $derived(eventsByDay(weeks.flat(), events))
	/** The day listed: the anchor, or the next one shown when it's on a hidden weekend. */
	const picked = $derived.by(() => {
		const days = weeks.flat()
		return days.find((d) => d >= anchor) ?? days.at(-1)!
	})
	const pickedEvents = $derived(byDay.get(picked) ?? [])
	let most = $derived.by(() => (void picked, LISTED))
	/** Draws the picked day's list down to a row, if it's there. */
	function listTo(id: string) {
		most = Math.max(most, pickedEvents.findIndex((e) => e.id === id) + 1)
	}
	const hidden = $derived(new Set(vm.view.hiddenRows))
	const byId = $derived(new Map(events.map((e) => [e.id, e])))
	/** A row's event, wherever it falls. */
	const eventOf = (id: string): CalEvent | undefined => byId.get(id) ?? (cal.field ? eventsIn([id], columnReader(vm.source), cal.field.id, cal.end?.id ?? null, null, dates)[0] : undefined)
	/** Whether a row has a date (is on the calendar somewhere). */
	const dated = (id: string) => !!cal.field && !!dates.read(vm.cell(id, cal.field.id).value).day

	/** The date can be changed here: the source edits and the date properties take a value. */
	const editable = $derived(!!vm.source.can.edit && !!cal.field && !cal.field.readOnly && !cal.field.computed && (!cal.end || (!cal.end.readOnly && !cal.end.computed)))
	const canAdd = $derived(!!vm.source.addRow && editable)

	/** The properties an event shows under its title: the view's shown ones, less the dates it's placed by. */
	const propFields = $derived(vm.fields.filter((f) => !f.primary && f.id !== cal.field?.id && f.id !== cal.end?.id))
	const hasProps = $derived(propFields.length > 0)
	/** The most lines an event's title takes. */
	const titleLines = $derived(cal.titleLines === 'auto' ? MAX_TITLE_LINES : cal.titleLines)
	// Room: how many bars fit in each week's row, measured, so the month fills the view's height. A
	// bar's height is the CSS's (--dv-cal-bar), read from a probe, or on Auto its own, measured at its
	// width (the measure layer); "+N more" takes a line of its own (MORE).
	const HEAD = 28
	const MORE = 24
	/** An event's line of properties, in the CSS's --dv-cal-bar too. */
	const PROPS = 20
	const auto = $derived(cal.titleLines === 'auto')
	let barH = $state(0)
	let probe = $state.raw<HTMLElement>()
	const BAR = $derived(barH || 22)
	const LANE = $derived(BAR + LANE_GAP)
	/** Each week's height, by week. Read together: each one set alone would draw its week before the next is read. */
	let weekHs = $state.raw<readonly number[]>([])
	function takeWeeks(box: Element) {
		const now = [...box.children].filter((el) => el.classList.contains('dv-cal-week')).map((el) => el.clientHeight)
		// An event's height with them: a week that knew only its own would draw as many as fit at the guess first.
		if (probe) barH = probe.clientHeight
		takeNew()
		if (now.length !== weekHs.length || now.some((h, i) => h !== weekHs[i])) weekHs = now
	}
	let weekSizes: ResizeObserver | undefined
	const measureWeek = (el: Element) => {
		untrack(() => takeWeeks(el.parentElement!))
		weekSizes ??= new ResizeObserver((entries) => {
			const box = entries.find((e) => e.target.isConnected)?.target.parentElement
			if (box) takeWeeks(box)
		})
		weekSizes.observe(el)
		return () => weekSizes!.unobserve(el)
	}
	/** On Auto: each measured bar's height, by its week's first day and row (a bar is another width in another week). Taken together: every one set works the weeks out again. */
	let barHs = $state.raw<ReadonlyMap<string, number>>(new Map())
	const barKey = (week: number, id: string) => `${weeks[week]?.[0]}\u0000${id}`
	const barKeys = new Map<Element, () => string>()
	const barsNew = new Set<Element>()
	/** A new object for each bar drawn, for the effect that takes them. */
	let barAdded = $state.raw({})
	let barSizes: ResizeObserver | undefined
	function takeHeights(bars: Iterable<Element>) {
		const next = new Map(barHs)
		let changed = false
		for (const el of bars) {
			const [key, h] = [barKeys.get(el)?.(), el.clientHeight]
			if (key === undefined || next.get(key) === h) continue
			next.set(key, h)
			changed = true
		}
		if (changed) barHs = next
	}
	/** `key` is asked as a height is taken: a bar stays drawn as its month changes, and is taken again only when its size does. */
	const measureBar = (key: () => string) => (el: Element) => {
		barKeys.set(el, key)
		barsNew.add(el)
		barAdded = {}
		barSizes ??= new ResizeObserver((entries) => takeHeights(entries.map((e) => e.target)))
		barSizes.observe(el)
		return () => {
			barSizes!.unobserve(el)
			barKeys.delete(el)
			barsNew.delete(el)
		}
	}
	/** Takes the bars drawn since the last time: once they all are, and before a week first knows its height and draws what fits. */
	function takeNew() {
		if (!barsNew.size) return
		untrack(() => takeHeights(barsNew))
		barsNew.clear()
	}
	$effect(() => {
		void barAdded
		takeNew()
	})
	const weekWas = perPlace<readonly CalEvent[]>()
	const byWeek = $derived(eventsByWeek(weeks, events).map((evs, i) => weekWas(i, evs, () => evs)))
	/** Every event of each week in its lane, as if all fit: the lanes the room is measured against. */
	const fullWas = perPlace<ReturnType<typeof layWeek>>()
	const full = $derived(weeks.map((w, i) => fullWas(i, [w, byWeek[i]], (was) => keepBars(was, layWeek(w, byWeek[i], byWeek[i].length)))))
	const topsOf = $derived.by(() => {
		const [heights, plain] = [auto ? barHs : null, BAR]
		return weeks.map((_, i) => laneTops(full[i].bars, (b) => heights?.get(barKey(i, b.ev.id)) || plain))
	})
	/** The same with no line of properties: a week that can't show all its events with it goes without, so more of them fit. */
	const bareTops = (i: number) => {
		const heights = auto ? barHs : null
		return laneTops(full[i].bars, (b) => (heights?.get(barKey(i, b.ev.id)) || BAR) - PROPS)
	}
	// On Auto: how many of each week's lanes are drawn unseen to be measured. Before a week is measured
	// its room is its share of the window; a lane once measured stays so while the week shows. A week the
	// month before or after shows too has every bar measured as it comes, since it's kept on the way there.
	const lanesWas = new Map<string, number>()
	const shared = $derived(new Set(auto ? [-1, 1].flatMap((n) => weeksFor(stepAnchor(anchor, 'month', n), 'month', cal.weekStart, cal.weekends).map((w) => w[0])) : []))
	const toMeasure = $derived.by((): readonly number[] => {
		if (!auto) return []
		const now = weeks.map((w, i) => {
			const room = (weekHs[i] || window.innerHeight / weeks.length) - HEAD - 4
			return [w[0], shared.has(w[0]) ? Infinity : Math.max(lanesThatCould(hasProps ? bareTops(i) : topsOf[i], room), lanesWas.get(w[0]) ?? 0)] as const
		})
		lanesWas.clear()
		for (const [day, n] of now) lanesWas.set(day, n)
		return now.map(([, n]) => n)
	})
	type Laid = ReturnType<typeof layWeek> & { days: string[]; tops: number[]; need: number; bare: boolean }
	const laidWas = perPlace<Laid>()
	const laid = $derived(
		weeks.map((w, i) => {
			const room = (weekHs[i] ?? 0) - HEAD - 4
			const all = topsOf[i]
			let [tops, fit] = [all, fitLanes(all, room, MORE)]
			const bare = hasProps && room > 0 && fit.lanes < all.length - 1
			if (bare) fit = fitLanes((tops = bareTops(i)), room, MORE)
			const { lanes, keep } = fit
			// The room a week needs: its day's number and two lanes, however tall they are.
			return laidWas(i, [w, byWeek[i], lanes, keep, bare, ...tops], (was) => keepBars(was, { days: w, tops, bare, need: all[Math.min(2, all.length - 1)], ...layWeek(w, byWeek[i], lanes, keep) }))
		}),
	)

	const LONG = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
	const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
	const MONTH_DAY = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
	// The bar fits itself (rule 58): Month / Week drops its labels, then the month's name shortens.
	let step = $state(0)
	const title = $derived.by(() => {
		if (span === 'month') return new Intl.DateTimeFormat(undefined, { month: step >= 2 ? 'short' : 'long', year: 'numeric' }).format(dayDate(`${month}-01`))
		if (span === 'day') return new Intl.DateTimeFormat(undefined, { weekday: step >= 2 ? undefined : 'long', month: step >= 2 ? 'short' : 'long', day: 'numeric', year: 'numeric' }).format(dayDate(anchor))
		const [a, b] = [dayDate(weeks[0][0]), dayDate(weeks[0].at(-1)!)]
		return `${MONTH_DAY.format(a)} – ${MONTH_DAY.format(b)}, ${b.getFullYear()}`
	})
	const weekdays = $derived(weeks[0].map((d) => WEEKDAY.format(dayDate(d))))
	const unit = $derived({ month: 'month', week: 'week', '3day': '3 days', day: 'day' }[span])

	const SPANS: { value: CalSpan; label: string; icon: 'lucide:calendar' | 'lucide:calendar-range' | 'lucide:columns-3' | 'lucide:calendar-1' }[] = [
		{ value: 'month', label: 'Month', icon: 'lucide:calendar' },
		{ value: 'week', label: 'Week', icon: 'lucide:calendar-range' },
		{ value: '3day', label: '3 days', icon: 'lucide:columns-3' },
		{ value: 'day', label: 'Day', icon: 'lucide:calendar-1' },
	]
	function setSpan(s: CalSpan) {
		vm.view.calendar = { ...(vm.view.calendar ?? {}), span: s }
	}

	let root = $state<HTMLDivElement>()
	$effect(() => {
		// The cleanup clears this model, not the next one the prop already gives.
		const m = vm
		vm.root = root ?? null
		const keys = (e: KeyboardEvent) => itemKey(e, vm)
		vm.keys = keys
		// A row the keys move to shows: the calendar goes to its month (or week).
		vm.reveal = (id) => {
			const e = eventOf(id)
			if (e && !(dots ? pickedEvents.some((x) => x.id === id) : weeks.flat().includes(e.start))) anchor = e.start
			if (dots) listTo(id)
			queueMicrotask(() => root?.querySelector(`[data-row-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' }))
		}
		// The arrows follow the calendar: in a month, ↓ is a week on.
		vm.arrow = (from, key) => {
			const e = values && placeOf(values.rows)(from) >= 0 ? eventOf(from) : undefined
			if (!e) return undefined
			const near = eventsNear(e, key, { span, weekStart: cal.weekStart, weekends: cal.weekends, shown: events, days: shownSpan, next: (day, by) => nextDay(values!, day, by, dates, cal.weekends), on: eventsFor })
			return calendarArrow(near, from, key, span, cal.weekStart, cal.weekends)
		}
		return () => {
			if (m.root === root) m.root = null
			if (m.keys === keys) m.keys = null
			m.reveal = null
			m.arrow = null
		}
	})

	// --- Dragging a row to another day: the days it would land on light up; release moves it.
	let drop = $state<{ from: string; to: string } | null>(null)
	const dayAt = (x: number, y: number) => document.elementsFromPoint(x, y).find((el) => el instanceof HTMLElement && el.dataset.day && root?.contains(el)) as HTMLElement | undefined

	function press(e: PointerEvent, id: string) {
		if (e.button !== 0 || !root) return
		if ((e.target as HTMLElement).closest('button, a, input')) return
		e.preventDefault()
		root.focus({ preventScroll: true })
		if (e.shiftKey) return pickItem(vm, id, 'extend')
		if (e.metaKey || e.ctrlKey) return pickItem(vm, id, 'toggle')
		const click = () => {
			vm.sel.clear()
			vm.sel.rowAnchor = id
			vm.open(id)
		}
		const ev = eventOf(id)
		const grabbed = dots ? picked : dayAt(e.clientX, e.clientY)?.dataset.day
		// In a phone's list a swipe is the scroll and a long press the menu, as in every list.
		const hold = dots && e.pointerType === 'touch' ? holdMenu(vm, id, e.clientX, e.clientY) : undefined
		if (!editable || !ev || !grabbed) return hold ? tapOrHold(e, click, hold) : click()
		const ids = vm.rowsFor(id).filter(dated)
		const held = root.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`)
		let ghost: ReturnType<typeof liftGhost> | null = null
		let by = 0
		dragFrom(e, {
			hold,
			scroller: root.querySelector<HTMLElement>('.dv-cal-scroll'),
			start: () => {
				if (held) ghost = liftGhost([held], e, { count: ids.length })
				// What's held dims in place while its ghost moves, as on a board.
				for (const r of ids) for (const el of root?.querySelectorAll(`[data-row-id="${CSS.escape(r)}"]`) ?? []) el.classList.add(LIFTED)
			},
			move: (m) => {
				ghost?.move(m)
				const over = dayAt(m.clientX, m.clientY)?.dataset.day
				by = over ? daysBetween(grabbed, over) : 0
				const from = over ? addDays(ev.start, by) : null
				// The same days while the pointer stays on one: every day drawn asks whether it's among them.
				if (from !== (drop?.from ?? null)) drop = from ? { from, to: addDays(ev.end, by) } : null
			},
			end: (dragged, _, cancelled) => {
				for (const el of root?.querySelectorAll(`.${LIFTED}`) ?? []) el.classList.remove(LIFTED)
				const moves = !!by && !cancelled && dragged
				// The ghost settles onto the event on its new day, or back where it was.
				ghost?.drop(moves ? () => root?.querySelector(`[data-row-id="${CSS.escape(id)}"]`) : 'start')
				drop = null
				if (!dragged) return hold && cancelled ? undefined : click()
				if (moves) move(ids, by)
			},
		})
	}

	/** Moves rows `by` days: their date, and their end date with it. One undo step. */
	function move(ids: string[], by: number) {
		const f = cal.field!.id
		const endF = cal.end?.id
		const edits = ids.flatMap((row) => {
			const out = []
			const v = vm.source.cell(row, f).value
			if (typeof v === 'string' && dayOf(v)) out.push({ row, field: f, value: shiftDate(v, by) })
			const w = endF ? vm.source.cell(row, endF).value : null
			if (endF && typeof w === 'string' && dayOf(w)) out.push({ row, field: endF, value: shiftDate(w, by) })
			return out
		})
		if (!edits.length) return
		const label = `Move ${vm.said(ids.length)}`
		const s = vm.source
		if (s.transact) s.transact(label, () => s.write(edits))
		else s.write(edits, label)
		vm.tell(`Moved ${vm.said(ids.length)}`)
	}

	/** A press on a block in the hours: ⌘ or Shift selects (true), else it's the block's own. */
	function pickTimed(e: PointerEvent, id: string) {
		root?.focus({ preventScroll: true })
		if (e.shiftKey) pickItem(vm, id, 'extend')
		else if (e.metaKey || e.ctrlKey) pickItem(vm, id, 'toggle')
		else return false
		return true
	}

	/** Moves rows `minutes` on in the hours: their date and their end date. One undo step. */
	function moveTime(ids: string[], minutes: number) {
		const f = cal.field!.id
		const endF = cal.end?.id
		const edits = ids.flatMap((row) =>
			[f, endF].flatMap((field) => {
				if (!field) return []
				const v = vm.source.cell(row, field).value
				return typeof v === 'string' && dayOf(v) ? [{ row, field, value: shiftMinutes(v, minutes) }] : []
			}),
		)
		if (!edits.length) return
		const label = `Move ${vm.said(ids.length)}`
		const s = vm.source
		if (s.transact) s.transact(label, () => s.write(edits))
		else s.write(edits, label)
		vm.tell(`Moved ${vm.said(ids.length)}`)
	}

	/** A row's end dragged in the hours: the End date property takes the day and time. */
	function resize(id: string, day: string, minutes: number) {
		if (!cal.end) return
		vm.source.write([{ row: id, field: cal.end.id, value: momentLike(vm.source.cell(id, cal.end.id).value, day, minutes) }], 'Change end time')
	}

	/** A new row on a day (at a time, in the hours): it takes that date, and its title is typed in place. */
	function addOn(day: string, from?: number, to?: number) {
		const s = vm.source
		if (!s.addRow || !cal.field) return
		let id = ''
		const run = () => {
			id = s.addRow!()
			vm.fillNew(id)
			const edits = [{ row: id, field: cal.field!.id, value: from === undefined ? day : atMinutes(day, from) }]
			if (cal.end && to !== undefined) edits.push({ row: id, field: cal.end.id, value: atMinutes(day, to) })
			s.write(edits)
		}
		if (s.transact) s.transact(`New ${vm.noun}`, run)
		else run()
		// A full day has no room for it: its "+N more" list opens, so its title is typed there.
		if (dots) listTo(id)
		else if (!hours && id && !laid.some((w) => w.bars.some((b) => b.ev.id === id))) moreDay = laid.flatMap((w) => w.days.filter((_, c) => w.hidden[c].some((e) => e.id === id)))[0] ?? null
		vm.startNew(id)
	}
	/** The day whose "+N more" list is open. */
	let moreDay = $state<string | null>(null)

	/** A row's colour with Color by: its option's hue (a multi-choice's first), as the --ev the item draws with. */
	function tone(id: string): string | undefined {
		const f = cal.color
		if (!f) return undefined
		const v = vm.cell(id, f.id).value
		const first = Array.isArray(v) ? v[0] : v
		const h = typeof first === 'string' ? asHue(optionOf(f, first)?.hue) : undefined
		return h ? `--ev: var(--parasol-hue-${h})` : undefined
	}

	// --- The sidebar: every row by day, then the rows with no date.
	/** On a phone's month it covers the days, so it's open only while a day is looked for there, not as the view was saved. */
	let sideOver = $state(false)
	const sidebar = $derived(dots ? sideOver : cal.sidebar)
	const setSidebar = (open: boolean) => (dots ? (sideOver = open) : (vm.view.calendar = { ...(vm.view.calendar ?? {}), sidebar: open || undefined }))
	let listedWas: readonly { day: string; events: readonly CalEvent[] }[] = []
	const listed = $derived.by(() => {
		const sorted = [...allEvents].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0) || (a.time?.getTime() ?? -1) - (b.time?.getTime() ?? -1))
		const groups: { day: string; events: CalEvent[] }[] = []
		for (const e of sorted) {
			const g = groups.at(-1)
			if (g?.day === e.start) g.events.push(e)
			else groups.push({ day: e.start, events: [e] })
		}
		// A day with the events it had is the one from before, so the list of every row draws only the days that changed.
		return (listedWas = keepSame(listedWas, groups, (g) => g.day, (a, b) => sameList(a.events, b.events)))
	})
	/** The first day from today with rows. */
	const ahead = $derived(listed.find((g) => g.day >= today)?.day)
	let undatedWas: readonly string[] = []
	const undated = $derived.by(() => {
		if (!values) return []
		const { rows, start } = values
		const now = rows.filter((_, i) => !dates.read(start[i]).day)
		return sameList(undatedWas, now) ? undatedWas : (undatedWas = now)
	})
	const shown = $derived(new Set(weeks.flat()))
	const DAY_NAME = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
	const DAY_YEAR = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
	function dayName(day: string) {
		if (day === today) return 'Today'
		if (day === addDays(today, 1)) return 'Tomorrow'
		if (day === addDays(today, -1)) return 'Yesterday'
		return (day.slice(0, 4) === today.slice(0, 4) ? DAY_NAME : DAY_YEAR).format(dayDate(day))
	}
	/** A row picked in the sidebar: the calendar goes to its day (its month, week or day) and selects it. */
	async function goTo(id: string) {
		const e = eventOf(id)
		vm.sel.pickRow(id, 'only')
		vm.sel.rowAnchor = id
		if (!e) return vm.open(id)
		anchor = e.start
		if (dots) {
			sideOver = false
			listTo(id)
		}
		await tick()
		root?.querySelector(`.dv-cal-scroll [data-row-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
	}
	// The hours are kept by how far down they're scrolled, a month by the week at its top.
	const place = keepPlace(() => vm, 'days', () => ({ by: root?.querySelector('.dv-cal-weeks') ? 'data-day' : null }))
	const sidePlace = keepPlace(() => vm, 'sidebar', () => ({ by: 'data-list-id' }))
	/** The sidebar opens at today (the first day from today with rows). */
	const atToday = (el: HTMLElement) => {
		if (comingBack(untrack(() => vm))) return
		el.querySelector<HTMLElement>('[data-list-today]')?.scrollIntoView({ block: 'start' })
	}

	const timeOf = (e: CalEvent) => (e.time && !Number.isNaN(e.time.getTime()) ? formatTime(`${String(e.time.getHours()).padStart(2, '0')}:${String(e.time.getMinutes()).padStart(2, '0')}`) : '')
	const inDrop = (day: string) => !!drop && day >= drop.from && day <= drop.to
	const dayNum = (day: string) => Number(day.slice(8))
	const LONG_DAY = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
	const daysEvents = (day: string) => events.filter((e) => e.start <= day && e.end >= day)
</script>

{#snippet bar(e: CalEvent, inList = false, bare = false)}
	<!-- A day's "+N more" list is in a popover, outside the calendar: a box of this component's own
	     round each of its events carries the event's look there. -->
	{#if inList}<div class="dv-cal-pop">{@render event(e, true)}</div>{:else}{@render event(e, false, false, bare)}{/if}
{/snippet}

{#snippet event(e: CalEvent, inList: boolean, listed = inList, bare = false)}
	{@const on = vm.sel.isRow(e.id)}
	{@const t = timeOf(e)}
	<!-- Drawn as selected unless it's the open event selected on its own (vm.showsSelected): that one keeps the open look. -->
	<div
		class="dv-cal-item"
		class:on={vm.showsSelected(e.id)}
		class:current={vm.opened === e.id}
		class:hidden-row={hidden.has(e.id)}
		class:in-list={listed}
		class:draggable={editable}
		class:rows={(hasProps && !bare) || cal.titleLines !== 1}
		data-row-id={inList ? undefined : e.id}
		data-testid={inList ? 'calendar-more-item' : 'calendar-item'}
		style={tone(e.id)}
		role={inList ? 'button' : 'gridcell'}
		tabindex="-1"
		aria-selected={inList ? undefined : on}
		onpointerdown={(ev) => (inList ? undefined : press(ev, e.id))}
		onclick={() => inList && vm.open(e.id)}
		onkeydown={(ev) => inList && ev.key === 'Enter' && vm.open(e.id)}
		oncontextmenu={(ev) => menuItem(ev, vm, e.id)}
	>
		<span class="dv-cal-top">
			<!-- The title starts at the event's edge on every line: the time follows it. -->
			<RowIcon {vm} id={e.id} size="1.15em" place="card" toggle={false} class="dv-cal-icon" />
			<ItemTitle {vm} id={e.id} lines={titleLines} class="dv-cal-title" />
			{#if t}<span class="dv-cal-time">{t}</span>{/if}
		</span>
		<!-- A press here is the event's (it opens or drags it), so the values aren't buttons of their own. -->
		{#if hasProps && !bare}<span class="dv-cal-props"><ItemFields {vm} id={e.id} fields={propFields} line sets={false} /></span>{/if}
	</div>
{/snippet}

{#snippet measured(b: Bar, week: number)}
	<!-- A bar as the month draws it on Auto, with its title's text alone (a title being typed would be a second field). -->
	<div class="dv-cal-slot" class:before={b.before} class:after={b.after} style:--span={b.span}>
		<div class="dv-cal-item rows" {@attach measureBar(() => barKey(week, b.ev.id))}>
			<span class="dv-cal-top">
				<RowIcon {vm} id={b.ev.id} size="1.15em" place="card" toggle={false} class="dv-cal-icon" />
				<span class="dv-cal-title block truncate font-medium"><span class="dv-cal-measure-text" style:-webkit-line-clamp={MAX_TITLE_LINES}><BreakText text={vm.title(b.ev.id)} /></span></span>
				{#if timeOf(b.ev)}<span class="dv-cal-time">{timeOf(b.ev)}</span>{/if}
			</span>
			{#if hasProps}<span class="dv-cal-props"></span>{/if}
		</div>
	</div>
{/snippet}

<!-- The keys walk the rows inside (the grid below); the focus parks here between them, as on a board. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_static_element_interactions -->
<div bind:this={root} class="dv-cal" class:hours class:dots class:auto style:--n={weeks[0].length} style:--dv-cal-fields={hasProps ? 1 : 0} style:--dv-cal-lines={auto ? 1 : cal.titleLines} tabindex="0" data-focus-park onkeydown={(e) => itemKey(e, vm) && e.preventDefault()} oncopy={(e) => itemCopy(e, vm)} data-testid="calendar" data-span={span}>
	<!-- An event's height as the CSS has it (--dv-cal-bar), for the lanes above. -->
	<div class="dv-cal-probe" aria-hidden="true" bind:this={probe} bind:clientHeight={barH}></div>
	<div class="dv-cal-bar" class:tight={step >= 4} {@attach barEdges()} {@attach fitBar({ steps: 4, step: () => step, set: (n) => (step = n) })}>
		{#if cal.field}
			<Button variant="ghost" size="icon-sm" aria-label={sidebar ? 'Hide sidebar' : 'Show sidebar'} aria-pressed={sidebar} onclick={() => setSidebar(!sidebar)} data-testid="calendar-sidebar-toggle" {@attach shellTooltip({ text: sidebar ? 'Hide sidebar' : 'Show sidebar' })}><ParasolIcon name="lucide:list" /></Button>
		{/if}
		<h2 class="dv-cal-heading" aria-live="polite" data-testid="calendar-title">{title}</h2>
		<span class="flex-1"></span>
		<SegmentedControl value={span} options={SPANS} label="Calendar span" onchange={setSpan} fit={false} labels={step >= 1 ? 'hide' : 'show'} collapsed={step >= 3} />
		{#if step >= 4}
			<Button variant="ghost" size="icon-sm" aria-label="Today" onclick={() => (anchor = today)} data-testid="calendar-today" {@attach shellTooltip({ text: 'Today' })}><ParasolIcon name="lucide:calendar-check" /></Button>
		{:else}
			<Button variant="ghost" size="sm" onclick={() => (anchor = today)} data-testid="calendar-today">Today</Button>
		{/if}
		<span class="dv-cal-steps">
			<Button variant="ghost" size="icon-sm" aria-label="Previous {unit}" onclick={() => (anchor = stepAnchor(anchor, span, -1))} data-testid="calendar-prev" {@attach shellTooltip({ text: `Previous ${unit}` })}><ParasolIcon name="lucide:chevron-left" /></Button>
			<Button variant="ghost" size="icon-sm" aria-label="Next {unit}" onclick={() => (anchor = stepAnchor(anchor, span, 1))} data-testid="calendar-next" {@attach shellTooltip({ text: `Next ${unit}` })}><ParasolIcon name="lucide:chevron-right" /></Button>
		</span>
	</div>

	{#if !cal.field}
		<p class="dv-cal-none" data-testid="calendar-no-date">A calendar shows {vm.words.rows} on a date. Add a date {vm.words.property} to see them here.</p>
	{:else}
		<div class="dv-cal-body">
		{#if sidebar}
			<nav class="dv-cal-side parasol-scroll-inset" aria-label="{vm.words.Rows} by day" data-testid="calendar-sidebar" {@attach atToday} {@attach sidePlace} {@attach markScrolls()}>
				{#each listed as g (g.day)}
					<section class="dv-cal-side-day" class:shown={shown.has(g.day)} data-list-today={g.day === ahead ? '' : undefined}>
						<h3 class="dv-cal-side-head" class:today={g.day === today}>{dayName(g.day)}</h3>
						{#each g.events as e (e.id)}
							{@const t = timeOf(e)}
							<button type="button" class="dv-cal-side-item" class:on={vm.sel.isRow(e.id)} style={tone(e.id)} onclick={() => goTo(e.id)} ondblclick={() => vm.open(e.id)} data-list-id={e.id} data-testid="calendar-sidebar-item">
								<span class="dv-cal-side-dot" aria-hidden="true"></span>
								<ItemTitle {vm} id={e.id} lines={1} class="dv-cal-side-title" />
								{#if t}<span class="dv-cal-time">{t}</span>{/if}
							</button>
						{/each}
					</section>
				{/each}
				{#if undated.length}
					<section class="dv-cal-side-day">
						<h3 class="dv-cal-side-head">No date</h3>
						{#each undated as id (id)}
							<button type="button" class="dv-cal-side-item" class:on={vm.sel.isRow(id)} style={tone(id)} onclick={() => goTo(id)} data-list-id={id} data-testid="calendar-sidebar-item">
								<span class="dv-cal-side-dot" aria-hidden="true"></span>
								<ItemTitle {vm} {id} lines={1} class="dv-cal-side-title" />
							</button>
						{/each}
					</section>
				{/if}
				{#if !listed.length && !undated.length}<p class="dv-cal-side-none">No {vm.words.rows}</p>{/if}
			</nav>
		{/if}
		<div class="dv-cal-scroll parasol-scroll-inset" hidden={dots && sidebar} {@attach place} {@attach markScrolls()}>
			{#if hours}
				<div role="grid" aria-label="{title}, by {cal.field.name}" aria-readonly={!editable} aria-multiselectable="true">
					<TimeGrid {vm} days={weeks[0]} {events} {dated} {editable} {canAdd} lane={LANE} {auto} fields={propFields} resizable={!!cal.end} {bar} {tone} pick={pickTimed} onmove={moveTime} onresize={resize} onadd={addOn} dropDays={inDrop} />
				</div>
			{:else if dots}
				<div role="grid" aria-label="{title}, by {cal.field.name}">
					<div class="dv-cal-heads" role="row">
						{#each weekdays as w, i (i)}<div class="dv-cal-weekday" role="columnheader">{w}</div>{/each}
					</div>
					{#each weeks as days (days[0])}
						<div class="dv-cal-dots-week" role="row" data-testid="calendar-week">
							{#each days as day (day)}
								{@const on = byDay.get(day) ?? []}
								<div class="dv-cal-dots-day" class:outside={day.slice(0, 7) !== month} class:today={day === today} class:drop={inDrop(day)} role="gridcell" data-day={day} data-testid="calendar-day">
									<button type="button" class="dv-cal-pick parasol-focus parasol-focus-inset" aria-label="{LONG.format(dayDate(day))}, {on.length ? vm.said(on.length) : `no ${vm.words.rows}`}" aria-pressed={day === picked} aria-current={day === today ? 'date' : undefined} onclick={() => (anchor = day)} data-testid="calendar-pick">
										<span class="dv-cal-num">{dayNum(day)}</span>
										<span class="dv-cal-dots">
											{#each on.slice(0, DOTS) as e (e.id)}<span class="dv-cal-dot" style={tone(e.id)}></span>{/each}
										</span>
									</button>
								</div>
							{/each}
						</div>
					{/each}
				</div>
				<section class="dv-cal-agenda" aria-label={LONG.format(dayDate(picked))} data-testid="calendar-agenda" {@attach holdsTouch}>
					<div class="dv-cal-agenda-head">
						<h3 class="dv-cal-agenda-day">{LONG_DAY.format(dayDate(picked))}</h3>
						{#if canAdd}
							<Button variant="ghost" size="sm" aria-label="{vm.words.add} on {LONG.format(dayDate(picked))}" onclick={() => addOn(picked)} data-testid="calendar-add"><ParasolIcon name="lucide:plus" />{vm.words.add}</Button>
						{/if}
					</div>
					{#if pickedEvents.length}
						<div class="dv-cal-agenda-list" role="grid" aria-label="{vm.words.Rows}, {LONG.format(dayDate(picked))}" aria-readonly={!editable} aria-multiselectable="true">
							{#each pickedEvents.slice(0, most) as e (e.id)}
								<div role="row">{@render event(e, false, true)}</div>
							{/each}
						</div>
						{#if pickedEvents.length > most}
							<Button variant="ghost" size="sm" onclick={() => (most += LISTED)} data-testid="calendar-show-more">Show {Math.min(LISTED, pickedEvents.length - most)} more</Button>
						{/if}
					{:else}
						<p class="dv-cal-agenda-none">No {vm.words.rows}</p>
					{/if}
				</section>
			{:else}
			<div class="dv-cal-grid" role="grid" aria-label="{title}, by {cal.field.name}" aria-readonly={!editable} aria-multiselectable="true">
				<div class="dv-cal-heads" role="row">
					{#each weekdays as w, i (i)}<div class="dv-cal-weekday" role="columnheader">{w}</div>{/each}
				</div>
				<div class="dv-cal-weeks">
					{#if auto}
						<!-- The bars of each week that could fit (toMeasure), at their width, unseen, for their height (`barHs`). -->
						<div class="dv-cal-measure" aria-hidden="true" inert>
							{#each full as wk, wi (weeks[wi][0])}
								<div class="dv-cal-measure-week">
									{#each weeks[wi] as day, c (day)}
										<div class="dv-cal-measure-day">
											{#each wk.bars.filter((b) => b.col === c && b.lane < toMeasure[wi]) as b (b.ev.id)}{@render measured(b, wi)}{/each}
										</div>
									{/each}
								</div>
							{/each}
						</div>
					{/if}
					{#each laid as wk, wi (wk.days[0])}
						<div class="dv-cal-week" class:bare={wk.bare} role="row" data-testid="calendar-week" style:--dv-cal-week-need={auto ? `${wk.need}px` : undefined} {@attach measureWeek}>
							{#each wk.days as day, c (day)}
								<div
									class="dv-cal-day"
									class:outside={day.slice(0, 7) !== month}
									class:today={day === today}
									class:weekend={isWeekend(day)}
									class:drop={inDrop(day)}
									role="gridcell"
									aria-label={LONG.format(dayDate(day))}
									data-day={day}
									data-testid="calendar-day"
								>
									<div class="dv-cal-date">
										<span class="dv-cal-num">{dayNum(day) === 1 && span === 'month' ? MONTH_DAY.format(dayDate(day)) : dayNum(day)}</span>
										{#if canAdd}
											<Button variant="ghost" size="icon-xs" class="dv-cal-add" aria-label="{vm.words.add} on {LONG.format(dayDate(day))}" onclick={() => addOn(day)} data-testid="calendar-add" {@attach shellTooltip({ text: vm.words.add })}><ParasolIcon name="lucide:plus" /></Button>
										{/if}
									</div>
									{#each wk.bars.filter((b) => b.col === c) as b (b.ev.id)}
										<div class="dv-cal-slot" class:before={b.before} class:after={b.after} style:top="{HEAD + wk.tops[b.lane]}px" style:--span={b.span}>
											{@render bar(b.ev, false, wk.bare)}
										</div>
									{/each}
									{#if wk.more[c]}
										<Popover.Root bind:open={() => moreDay === day, (on) => (moreDay = on ? day : moreDay === day ? null : moreDay)}>
											<Popover.Trigger class="dv-cal-more" style="top: {HEAD + wk.tops[wk.used]}px" data-testid="calendar-more">+{wk.more[c]}<span class="dv-cal-more-word">{' more'}</span></Popover.Trigger>
											<Popover.Content class="w-64 gap-1 p-1.5" align="start" aria-label={LONG.format(dayDate(day))}>
												<p class="dv-cal-more-head">{LONG.format(dayDate(day))}</p>
												{#each daysEvents(day) as e (e.id)}{@render bar(e, true)}{/each}
											</Popover.Content>
										</Popover.Root>
									{/if}
								</div>
							{/each}
						</div>
					{/each}
				</div>
			</div>
			{/if}
		</div>
		</div>
	{/if}
</div>
<!-- Edit property and the bulk bar's buttons open their editor here, wherever the view is placed. -->
<BulkEditor {vm} />

<style>
	.dv-cal {
		--dv-cal-weekend: color-mix(in srgb, var(--parasol-tint-hover) 50%, transparent);
		/* An event's height: its title's lines (Title lines), then a line of its properties when it shows them. */
		--dv-cal-bar: calc(22px + (var(--dv-cal-lines, 1) - 1) * var(--parasol-leading-label) + var(--dv-cal-fields, 0) * 20px);
		--dv-cal-lane: calc(var(--dv-cal-bar) + 2px);
		position: relative;
		display: flex;
		flex-direction: column;
		height: 100%;
		min-height: 0;
	}
	/* A week short of room: its events go without their line of properties. The week's own least height stays, so it can't change its mind. */
	.dv-cal-week.bare .dv-cal-slot {
		--dv-cal-bar: calc(22px + (var(--dv-cal-lines, 1) - 1) * var(--parasol-leading-label));
	}
	.dv-cal-probe {
		position: absolute;
		width: 0;
		height: var(--dv-cal-bar);
		visibility: hidden;
		pointer-events: none;
	}
	.dv-cal-bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		/* Its first and last glyphs line up with the toolbar's (barEdges). */
		padding-block: var(--parasol-space-2);
		padding-inline: calc(var(--parasol-bar-gutter, var(--parasol-space-4)) - var(--parasol-bar-hang-start, 0px)) calc(var(--parasol-bar-gutter-end, var(--parasol-bar-gutter, var(--parasol-space-4))) - var(--parasol-bar-hang-end, 0px));
	}
	/* Its last form, where no bar gutter is set: a smaller inset at the sides. */
	.dv-cal-bar.tight {
		padding-inline: calc(var(--parasol-bar-gutter, var(--parasol-space-2)) - var(--parasol-bar-hang-start, 0px)) calc(var(--parasol-bar-gutter-end, var(--parasol-bar-gutter, var(--parasol-space-2))) - var(--parasol-bar-hang-end, 0px));
	}
	/* fitBar measures what each form needs, so nothing in the bar shrinks. */
	.dv-cal-bar > :global(*) {
		flex-shrink: 0;
	}
	.dv-cal-heading {
		margin: 0;
		font-size: var(--parasol-type-title);
		font-weight: 600;
		white-space: nowrap;
	}
	.dv-cal-steps {
		display: flex;
	}
	.dv-cal-none {
		margin: var(--parasol-space-6) var(--parasol-gutter);
		color: var(--muted-foreground);
	}
	/* The sidebar beside the calendar. */
	.dv-cal-body {
		flex: 1;
		display: flex;
		min-height: 0;
	}
	.dv-cal-side {
		flex: none;
		width: calc(var(--parasol-space-12) * 5);
		overflow-y: auto;
		/* Its rows start on the page's gutter, their fills a row's padding outside it. */
		padding: 0 var(--parasol-space-2) var(--parasol-space-3) calc(var(--parasol-gutter) - var(--parasol-space-2));
		border-inline-end: 1px solid var(--border);
	}
	.dv-cal-side-day + .dv-cal-side-day {
		margin-top: var(--parasol-space-2);
	}
	.dv-cal-side-head {
		position: sticky;
		top: 0;
		z-index: 1;
		margin: 0;
		padding: var(--parasol-space-1-5) var(--parasol-space-2) var(--parasol-space-1);
		background: var(--background);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		font-weight: 600;
	}
	.dv-cal-side-head.today {
		color: var(--destructive-text);
	}
	.dv-cal-side-item {
		--ev: var(--primary);
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		width: 100%;
		height: max(var(--parasol-space-7), var(--parasol-finger, 0px));
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-4);
		color: var(--foreground);
		font-size: var(--parasol-type-label);
		text-align: start;
		cursor: pointer;
	}
	@media (hover: hover) {
		.dv-cal-side-item:hover:not(.on) {
			background: var(--accent);
		}
	}
	.dv-cal-side-item.on {
		background: color-mix(in oklab, var(--parasol-selected-hue, var(--primary)) var(--parasol-selected-mix, 9%), transparent);
	}
	/* The days on screen now read a little stronger than the rest. */
	.dv-cal-side-day:not(.shown) .dv-cal-side-item:not(.on) {
		color: var(--muted-foreground);
	}
	.dv-cal-side-dot {
		flex: none;
		width: var(--parasol-space-2);
		height: var(--parasol-space-2);
		border-radius: var(--parasol-radius-full);
		background: var(--ev);
	}
	.dv-cal-side :global(.dv-cal-side-title) {
		flex: 1;
		min-width: 0;
	}
	.dv-cal-side-none {
		margin: var(--parasol-space-3) var(--parasol-space-2);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
	.dv-cal-scroll {
		flex: 1;
		min-width: 0;
		min-height: 0;
		overflow: auto;
		padding: 0 var(--parasol-space-4) var(--parasol-space-3);
	}
	/* No rubber band, only on an axis it scrolls (markScrolls): grown to fit inside a page that
	   scrolls, the calendar must not end the wheel there. */
	.dv-cal-side:global([data-scrolls-y]),
	.dv-cal-scroll:global([data-scrolls-y]) {
		overscroll-behavior-y: none;
	}
	.dv-cal-scroll:global([data-scrolls-x]) {
		overscroll-behavior-x: none;
	}
	/* The scrollbar's room is kept while it's away (scrollbars.css), so nothing moves sideways when
	   it comes and goes; the end padding gives the gutter back, so with no scrollbar it looks the same. */
	@supports selector(::-webkit-scrollbar) {
		.dv-cal-scroll {
			scrollbar-gutter: stable;
			padding-inline-end: calc(var(--parasol-space-4) - var(--parasol-scrollbar-gutter));
		}
	}
	.dv-cal-grid {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-width: calc(var(--parasol-space-12) * 10);
	}
	.dv-cal-heads {
		display: grid;
		grid-template-columns: repeat(var(--n), minmax(0, 1fr));
	}
	.dv-cal-weekday {
		padding: var(--parasol-space-1) var(--parasol-space-2);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		text-align: end;
	}
	/* A phone's month: the days alone, no lines, each a dot per event under its number, and the
	   picked day's events under them. */
	.dv-cal.dots .dv-cal-scroll {
		padding-inline: var(--parasol-space-2);
	}
	@supports selector(::-webkit-scrollbar) {
		.dv-cal.dots .dv-cal-scroll {
			padding-inline-end: max(0px, calc(var(--parasol-space-2) - var(--parasol-scrollbar-gutter)));
		}
	}
	.dv-cal.dots .dv-cal-weekday {
		padding-inline: 0;
		text-align: center;
	}
	.dv-cal.dots .dv-cal-side {
		width: 100%;
		border-inline-end: 0;
	}
	.dv-cal-dots-week {
		display: grid;
		grid-template-columns: repeat(var(--n), minmax(0, 1fr));
	}
	.dv-cal-dots-day {
		min-width: 0;
		border-radius: var(--parasol-radius-8);
	}
	.dv-cal-dots-day.drop {
		background: color-mix(in oklab, var(--primary) 10%, var(--background));
	}
	.dv-cal-pick {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--parasol-space-0-5);
		width: 100%;
		height: var(--parasol-space-12);
		border-radius: inherit;
		cursor: pointer;
	}
	.dv-cal.dots .dv-cal-num {
		min-width: var(--parasol-space-7);
		height: var(--parasol-space-7);
		padding: 0 var(--parasol-space-1);
		border-radius: var(--parasol-radius-full);
		text-align: center;
		font-size: var(--parasol-type-body);
		line-height: var(--parasol-space-7);
	}
	@media (hover: hover) {
		.dv-cal-pick:hover:not([aria-pressed='true']) .dv-cal-num {
			background: var(--accent);
		}
	}
	/* The picked day, filled as the date picker's is. */
	.dv-cal-pick[aria-pressed='true'] .dv-cal-num {
		background: var(--primary);
		color: var(--primary-foreground);
		font-weight: 600;
	}
	.dv-cal-dots {
		display: flex;
		gap: var(--parasol-space-0-5);
		height: var(--parasol-space-1-5);
	}
	.dv-cal-dot {
		--ev: var(--primary);
		width: var(--parasol-space-1-5);
		height: var(--parasol-space-1-5);
		border-radius: var(--parasol-radius-full);
		background: var(--ev);
	}
	.dv-cal-agenda {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		margin-top: var(--parasol-space-2);
		padding: var(--parasol-space-1) var(--parasol-space-2) 0;
		border-top: 1px solid var(--border);
	}
	.dv-cal-agenda-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		min-height: var(--parasol-space-8);
	}
	.dv-cal-agenda-day {
		margin: 0;
		font-size: var(--parasol-type-body);
		font-weight: 600;
	}
	.dv-cal-agenda-list {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
	}
	.dv-cal-agenda-none {
		margin: 0;
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
	/* The lines between days are the gaps over the border colour. */
	.dv-cal-weeks {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 1px;
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--border);
		overflow: hidden;
		position: relative;
	}
	.dv-cal-week {
		flex: 1 1 0;
		display: grid;
		grid-template-columns: repeat(var(--n), minmax(0, 1fr));
		gap: 1px;
		/* Room for the day's number and two events, however tall an event is (on Auto, its two lanes'). */
		min-height: max(calc(var(--parasol-space-12) * 2), calc(28px + var(--dv-cal-week-need, 2 * var(--dv-cal-lane)) + var(--parasol-space-1)));
	}
	/* Title lines on Auto: a bar is as tall as its title wraps to (a one-line event's height at least). */
	.dv-cal.auto :global(.dv-cal-slot) {
		height: auto;
	}
	.dv-cal.auto :global(.dv-cal-slot > .dv-cal-item) {
		min-height: var(--dv-cal-bar);
	}
	.dv-cal-measure {
		position: absolute;
		inset-inline: 0;
		top: 0;
		visibility: hidden;
		pointer-events: none;
	}
	.dv-cal-measure-week {
		display: grid;
		grid-template-columns: repeat(var(--n), minmax(0, 1fr));
		gap: 1px;
	}
	.dv-cal-measure-day {
		position: relative;
		min-width: 0;
	}
	.dv-cal-measure-text {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		overflow: hidden;
		white-space: normal;
		overflow-wrap: anywhere;
	}
	.dv-cal-day {
		position: relative;
		min-width: 0;
		background: var(--background);
	}
	/* Saturdays and Sundays: a faint tint (half the hover tint), as Notion and Google Calendar shade them. */
	.dv-cal-day.weekend {
		background: linear-gradient(var(--dv-cal-weekend), var(--dv-cal-weekend)) var(--background);
	}
	.dv-cal-day.drop {
		background: color-mix(in oklab, var(--primary) 10%, var(--background));
	}
	/* The day's number at the end, New before it when both fit; in a day too narrow for both
	   ("Dec 1" in a phone's month) New wraps onto a line the head's height cuts off. */
	.dv-cal-date {
		display: flex;
		flex-direction: row-reverse;
		flex-wrap: wrap;
		align-items: center;
		align-content: flex-start;
		gap: var(--parasol-space-1);
		height: 28px;
		/* The number ends where the day's name above does. */
		padding: 2px var(--parasol-space-2) 0;
		overflow: hidden;
		container-type: inline-size;
	}
	/* A narrow day draws its head tighter, so New still fits beside a day's number. */
	@container (max-width: 4.5rem) {
		.dv-cal-day :global(.dv-cal-add) {
			margin-inline-end: calc(-1 * var(--parasol-space-1));
		}
	}
	.dv-cal-num {
		height: var(--parasol-space-6);
		font-size: var(--parasol-type-label);
		line-height: var(--parasol-space-6);
		color: var(--foreground);
		/* "Dec 1" stays on one line in a narrow day: New (shown on hover) gives way to it. */
		flex: none;
		white-space: nowrap;
	}
	/* Days of the months either side: the same surface, their numbers greyed (Notion's). */
	.outside .dv-cal-num {
		color: var(--muted-foreground);
	}
	/* Today: its number in red and bold with no fill, the date picker's today (macOS Calendar's
	   mini month), so a selection's fill stays the loudest thing on a day. */
	.today .dv-cal-num {
		color: var(--destructive-text);
		font-weight: 600;
	}
	/* "+N more": a quiet line under the bars that fit, opening the day's list. */
	.dv-cal :global(.dv-cal-more) {
		position: absolute;
		left: var(--parasol-space-1);
		right: var(--parasol-space-1);
		height: 22px;
		padding: 0 var(--parasol-space-1-5);
		border-radius: var(--parasol-radius-4);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		text-align: start;
		white-space: nowrap;
		cursor: pointer;
		container-type: inline-size;
	}
	/* A narrow day says "+2": "more" is still read out. */
	@container (max-width: 4.5rem) {
		.dv-cal :global(.dv-cal-more-word) {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
	/* A narrow event keeps its title: the time is still read out, and the hours show it. */
	@container (max-width: 7rem) {
		:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item .dv-cal-time) {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
	@media (hover: hover) {
		.dv-cal :global(.dv-cal-more:is(:hover, [data-state='open'])) {
			background: var(--accent);
			color: var(--foreground);
		}
	}
	/* New on a day shows on hover (and when the day holds the focus). */
	.dv-cal-day :global(.dv-cal-add) {
		opacity: 0;
	}
	/* Not while an event is dragged: the pointer is moving it, not adding one. */
	:global(html.parasol-dragging) .dv-cal-day :global(.dv-cal-add) {
		visibility: hidden;
	}
	/* Where nothing hovers (a tablet) it always shows, no taller than the day's head. */
	@media (hover: none) {
		.dv-cal-day :global(.dv-cal-add) {
			height: var(--parasol-space-6);
			opacity: 1;
		}
	}
	.dv-cal-day:hover :global(.dv-cal-add),
	.dv-cal-day :global(.dv-cal-add:focus-visible) {
		opacity: 1;
	}
	/* A bar starts in its first day here and reaches across the days it covers (the 1px lines too). */
	.dv-cal :global(.dv-cal-slot) {
		position: absolute;
		left: var(--parasol-space-1);
		z-index: 1;
		width: calc(var(--span) * 100% + (var(--span) - 1) * 1px - 2 * var(--parasol-space-1));
		height: var(--dv-cal-bar);
	}
	.dv-cal :global(.dv-cal-slot.before) {
		left: 0;
		width: calc(var(--span) * 100% + (var(--span) - 1) * 1px - var(--parasol-space-1));
	}
	.dv-cal :global(.dv-cal-slot.after) {
		width: calc(var(--span) * 100% + (var(--span) - 1) * 1px - var(--parasol-space-1));
	}
	.dv-cal :global(.dv-cal-slot.before.after) {
		width: calc(var(--span) * 100% + (var(--span) - 1) * 1px);
	}
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item) {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		height: 100%;
		/* Its width is the slot's; the time below hides in a narrow one. */
		container-type: inline-size;
		padding: 0 var(--parasol-space-1-5);
		/* An event, the same in the month, the All day strip and the hours: a tint of its colour
		   (--ev: the theme's primary, or its option's hue with Color by) with a bar of it at the
		   start. The tint follows the hues' own (--parasol-hue-tint-mix, stronger in dark themes), so it
		   reads on light, dark and Yin alike. */
		--ev: var(--primary);
		border: 1px solid transparent;
		border-inline-start: 3px solid var(--ev);
		border-radius: var(--parasol-radius-4);
		--ev-mix: calc(var(--parasol-hue-tint-mix, 14%) * 1.5);
		background: color-mix(in oklab, var(--ev) var(--ev-mix), var(--background));
		color: var(--foreground);
		font-size: var(--parasol-type-label);
		overflow: hidden;
		/* A click opens it, so the pointer says so, even where it can be dragged (no open hand at
		   rest); a drag in the month shows the grabbing hand while it's held. */
		cursor: pointer;
	}
	:is(.dv-cal, .dv-cal-pop) :global(.before .dv-cal-item) {
		border-inline-start: 1px solid transparent;
		border-start-start-radius: 0;
		border-end-start-radius: 0;
	}
	:is(.dv-cal, .dv-cal-pop) :global(.after .dv-cal-item) {
		border-start-end-radius: 0;
		border-end-end-radius: 0;
	}
	/* Hover: the kit's hover tint over the event's own (a stronger mix of its colour alone barely
	   showed, in dark themes most). */
	@media (hover: hover) {
		:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item:is(:hover, .sizing):not(.on)) {
			background-image: linear-gradient(var(--parasol-tint-hover), var(--parasol-tint-hover));
		}
	}
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item:is(.current, .on)) {
		border-color: var(--ev);
	}
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item.on) {
		background: color-mix(in oklab, var(--ev) calc(var(--ev-mix) + 16%), var(--background));
	}
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item.hidden-row) {
		opacity: 0.5;
	}
	/* The page icon, the title and the time are the event's line; with its properties under them
	   they are its first row. */
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-top) {
		display: contents;
	}
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item.rows) {
		flex-direction: column;
		align-items: stretch;
		justify-content: flex-start;
		gap: 0;
		padding-block: 1px;
	}
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item.rows > .dv-cal-top) {
		display: flex;
		align-items: flex-start;
		gap: var(--parasol-space-1);
		min-width: 0;
		line-height: var(--parasol-leading-label);
	}
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item.rows > .dv-cal-top .dv-cal-icon) {
		margin-block-start: 0.1em;
	}
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-props) {
		display: flex;
		align-items: center;
		flex: none;
		min-width: 0;
		height: 20px;
		overflow: hidden;
	}
	/* The values keep their width, and one that doesn't fit whole goes: it wraps onto a line the
	   height cuts off (a list row's line cuts it instead, which here would leave a pill its first
	   letters). They start on the title's edge, with nothing hanging past it to be clipped flat. */
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-props .dv-fields.line) {
		--dv-pill-hang: 0px;
		flex-wrap: wrap;
		align-content: flex-start;
		gap: 0 var(--parasol-space-1);
		height: 100%;
	}
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-props .dv-fields.line > .dv-field.dv-field) {
		flex-shrink: 0;
		max-width: 100%;
		height: 100%;
	}
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item.in-list) {
		height: max(var(--parasol-space-7), var(--parasol-finger, 0px));
	}
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item.in-list.rows) {
		height: auto;
		min-height: max(var(--parasol-space-7), var(--parasol-finger, 0px));
		padding-block: var(--parasol-space-0-5);
	}
	.dv-cal.dots :global(.dv-cal-item.in-list.rows) {
		justify-content: center;
	}
	/* In a list the events needn't match: one with no values has no line for them. */
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item.in-list .dv-cal-props:empty) {
		display: none;
	}
	.dv-cal-pop + .dv-cal-pop {
		margin-top: var(--parasol-space-0-5);
	}
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-time) {
		flex: none;
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
	/* The event's page icon: the gap spaces it. */
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item .dv-cal-icon) {
		margin-inline-end: 0;
	}
	:is(.dv-cal, .dv-cal-pop) :global(.dv-cal-item .dv-cal-title) {
		flex: 1;
		min-width: 0;
		font-weight: 500;
	}
	.dv-cal-more-head {
		margin: 0;
		padding: var(--parasol-space-1) var(--parasol-space-1-5);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
</style>
