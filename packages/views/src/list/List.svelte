<!--
  The list view: one row per item, drawn with the kit's ListRow: its title, its properties on a
  line underneath, and its picture at the end (when the view has a cover). Grouped, each group is a section.
  Layout settings' row options (core/view.ts ListRows) make it a mail or contacts list: the
  picture at the start, square; a property at the end of the title line (a date); a set number of
  lines (1 the title; 2 the properties on one line; 3 then a preview: the page's opening words or a
  text property, on as many lines as `previewLines`). With a longer preview or titles that wrap, a
  row is a card whose title, properties and preview share its lines (ListRows, listCard). It narrows to ~240px with nothing cut but text. `unread` names a checkbox property
  that marks a row unread (a bolder title and a dot at its end, as in Mail), and `initials` the
  property whose first letter a row with no picture (or one that fails to load) shows in its place.
  Pointer and keys are the item layouts' shared ones (../parts/items.ts): press to select, drag
  to move.
-->
<script lang="ts">
	import NoMatches from '../parts/NoMatches.svelte'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip, ListRow, Skeleton, markScrolls, paneEnd } from '@parasolui/ui/desktop'
	import type { ViewModel } from '../view-model.svelte'
	import { GroupHeader, type Hue } from '@parasolui/ui/group-header'
	import ItemFields from '../parts/ItemFields.svelte'
	import ItemTitle from '../parts/ItemTitle.svelte'
	import RowIcon from '../parts/RowIcon.svelte'
	import SubitemToggle from '../parts/SubitemToggle.svelte'
	import { subitemDisplay } from '../core/subitems'
	import SortOnceItems from '../parts/SortOnceItems.svelte'
	import NewGroup from '../parts/NewGroup.svelte'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import BulkEditor from '../parts/BulkEditor.svelte'
	import { searchMissed } from '../parts/no-matches'
	import { marquee } from '../parts/marquee'
	import { edgeFadeOptions, listFade, RowWindow, searchScrollsToTop, type Positional } from '@parasolui/ui/list'
	import { holdTopWhileFilling, windowWhileFilling } from '../parts/hold-top.svelte'
	import { keepPlace } from '../parts/view-place.svelte'
	import { anyCover, coverPicture, itemCopy, itemKey, menuItem, openItem, pressItem, triageKey } from '../parts/items'
	import { isPaged } from '../sources/paged.svelte'
	import ScrollPopout from '../parts/ScrollPopout.svelte'
	import { frameStyle } from '@parasolui/ui/picture'
	import { initialOf, listCard, listOwnFields, listPlaceholder, listRows, openTip, shortAge, shortWhen, shownCover, titleRenames } from '../core/view'
	import { placeOf as placeOfRow, rowCount } from '../core/query'
	import type { RowGroup } from '../core'
	import { placeInGroup } from '../core/group-places'
	import LoadMore from '../parts/LoadMore.svelte'
	import { MediaQuery, SvelteSet } from 'svelte/reactivity'
	import { formatValue, isEmpty } from '../core/types'
	import { plainText } from '../core/rich'
	import { previewBodyOf, type Field } from '../core/model'
	import { previewText } from '@parasolui/editor/preview-json'
	import { keepInPlace } from '../parts/anchor'
	import { GroupedOrder, rowsOf } from '../parts/grouped-order'
	import { layoutMotion } from '../parts/reorder.svelte'
	import { holdsTouch } from '@parasolui/ui/drag'
	import { CheckMark, relativeClock } from '@parasolui/ui/value'
	import { viewport } from '@parasolui/ui/viewport'
	import { canCheck, checkStateOf, toggledCheck } from '../core/check'
	import { viewHeading } from '../parts/view-heading'
	import { tick, untrack } from 'svelte'

	/** A phone's screen, too narrow for a title and its values on one line. */
	const small = new MediaQuery('(max-width: 480px)', false)

	let { vm }: { vm: ViewModel } = $props()

	let root = $state<HTMLDivElement>()
	// Rows slide when the view re-sorts, filters or groups, and cascade in on the first render; not
	// beside a table's side peek, where the list takes the table's place and must show its rows at once.
	layoutMotion(() => vm, () => root, { stagger: untrack(() => vm.layout === vm.view.kind) })
	// Where focus goes back to after a menu or the bulk bar acts (vm.refocus).
	$effect(() => {
		// The cleanup clears this model, not the next one the prop already gives.
		const m = vm
		vm.root = root ?? null
		if (root && vm.focusNext) {
			vm.focusNext = false
			root.focus({ preventScroll: true })
		}
		// Its keys, for a key pressed while focus was nowhere (ViewHost hands it here).
		const keys = (e: KeyboardEvent) => triageKey(e, vm) || itemKey(e, vm)
		vm.keys = keys
		return () => {
			if (m.root === root) m.root = null
			if (m.keys === keys) m.keys = null
		}
	})
	const heading = viewHeading()
	const cover = $derived(vm.view.gallery.cover)
	/** Layout settings' Click to rename: a click on a title types in it, with Open beside it. */
	const renames = $derived(titleRenames(vm.view))
	const hidden = $derived(new Set(vm.view.hiddenRows))
	/** Layout settings' row options (ListRows): picture side, the title line's property, lines, preview. */
	const saved = $derived(listRows(vm.view))
	const folded = $derived(saved.inline && small.current)
	/** One line (ListRows.inline) is two on a phone: the values go under the title, which would keep room for a word beside them. */
	const rows = $derived(folded ? { ...saved, inline: false, lines: 2 as const } : saved)
	/** A picture slot at the row's start, kept on every row so titles line up, but only when some row has a picture. */
	const lead = $derived(!!cover && rows.picture === 'start' && anyCover(vm))
	const own = $derived(listOwnFields(vm.view))
	const lineFields = $derived(vm.listFields.filter((f) => !own.has(f.id)))
	const setFromPlaceholder = (id: string) => (f: Field, at: DOMRect) => vm.setFrom(f.id, id, at)
	/**
	 * The view shows a property on the line under the title: every row keeps that line, a row with
	 * no value too, so the rows are one height (as Mail's, Notes' and Notion's rows are).
	 */
	const reserve = $derived(lineFields.some((f) => !f.primary && f.id !== shownCover(vm.view)))
	/** The property a row leads with, over its title (ListRows.headline). */
	const headline = $derived(rows.headline ? vm.source.fields.find((f) => f.id === rows.headline) : undefined)
	/** What follows the headline is all pills: they stay whole. Text there is cut before the headline is. */
	const pills = $derived(lineFields.every((f) => f.type === 'choice' || f.type === 'multi'))
	/** One line: title, then the properties at its end (ListRows.inline). */
	const oneLine = $derived(!headline && (rows.inline || rows.lines === 1))
	/**
	 * A card (ListRows.previewLines, .titleLines): its lines are shared. The title takes what it wraps
	 * to, the properties one line when the row has a value among them, the preview the rest (ListRow
	 * `lines`). Every card is as tall as the tallest it can be: a wrapped title and the properties line.
	 */
	const card = $derived(listCard(vm.view))
	const cardLines = $derived(1 + rows.previewLines + (reserve ? 1 : 0))
	const cardHeight = $derived(
		`calc(${rows.titleLines} * var(--parasol-leading-body) + ${cardLines - rows.titleLines} * var(--parasol-leading-label) + ${reserve ? 2 : 1} * 0.25rem${rows.aside && rows.asidePlace === 'above' ? ' + var(--parasol-leading-caption) + 0.25rem' : ''})`,
	)
	const hasValues = (id: string) => lineFields.some((f) => !f.primary && f.id !== shownCover(vm.view) && !isEmpty(vm.cell(id, f.id).value))
	/** The row keeps its properties' line: always, or with Hide empty lines (ListRows.hideEmptyLines) only when a value or a placeholder is on it. */
	const keepsLine = (id: string) => reserve && (!rows.hideEmptyLines || hasValues(id) || (!!placeholder && lineFields.some((f) => !!placeholder(f))))
	/** A title may take two lines (Wrap titles), except on a one-line row. */
	const titleLines = $derived(rows.titleLines > 1 && !oneLine ? 2 : 1)
	/** The most lines a title takes: a row of set lines' (above), or on Auto the view's Title lines (unset: as many as it needs). */
	const titleMax = $derived(rows.lines || rows.inline ? titleLines : vm.view.list?.titleLines)
	/** Layout settings' Empty properties (ListRows.empty, .placeholders): an empty property's placeholder, a click on which sets it. Only where rows can be edited. */
	const placeholder = $derived(vm.source.can.edit && !card && (vm.view.list?.empty || vm.view.list?.placeholders) ? (f: Field) => listPlaceholder(vm.view, f) : undefined)
	/** Some row here has sub-items to show. */
	const hasParents = $derived.by(() => {
		const counts = vm.result.subitems
		for (const id in counts) if (counts[id].shown) return true
		return false
	})
	/** The view nests sub-items: each row starts with its indent and toggle. With none to nest there's no column for them, so the rows start under the heading as any list's do. */
	const nests = $derived(hasParents && !!vm.view.subitems && subitemDisplay(vm.view.subitems, vm.layout) === 'nested')
	/** On a phone the toggle goes to the row's end (Todoist's app), away from the checkbox a thumb reaches for. */
	const toggleAtEnd = $derived(nests && viewport.phone)
	/**
	 * In a column, or under a heading, the toggles hang in the margin (Todoist, Notion), so a top row's
	 * checkbox or title keeps the heading's edge. A full-width list has no margin: its toggles start at its
	 * edge. The margin is kept while no row has sub-items, so the rows don't shift when one gets some.
	 */
	const hangs = $derived(!viewport.phone && !!vm.view.subitems && subitemDisplay(vm.view.subitems, vm.layout) === 'nested' && (!!rows.column || !!heading?.()))
	/**
	 * Layout settings' Checkbox (ListRows.check): the property drawn as a box at the row's start, after
	 * a nested row's toggle (as Notion and Todoist put it). Only one that can be a checkbox now: a
	 * choice property that lost its Unchecked or Checked group draws no box.
	 */
	const checkField = $derived(rows.check ? vm.source.fields.find((f) => f.id === rows.check && canCheck(f)) : undefined)
	const checkOf = (id: string) => (checkField ? checkStateOf(checkField, vm.cell(id, checkField.id).value) : 'unchecked')
	const canTick = $derived(!!checkField && vm.source.can.edit && !checkField.readOnly && !checkField.computed)
	function tickRow(id: string) {
		const f = checkField!
		// A choice in several may be here only in part (vm.held).
		vm.held([id], [f.id], () => {
			const value = toggledCheck(f, vm.cell(id, f.id).value)
			if (value === undefined) return
			vm.source.write([{ row: id, field: f.id, value }], checkOf(id) === 'checked' ? `Uncheck ${f.name}` : `Check ${f.name}`)
		})
	}
	/** Option/Alt-click or a long press on a choice's box, or any click on an in-between one (Doing could mean either way): its options, under the box (the picker a placeholder opens). */
	const checkChoices = (id: string) => (e: HTMLElement) => checkField && vm.setProperty(checkField.id, [id], e.getBoundingClientRect(), true)
	const asideField = $derived(rows.aside ? vm.source.fields.find((f) => f.id === rows.aside) : undefined)
	const previewField = $derived(rows.lines === 3 && rows.preview && rows.preview !== 'content' ? vm.source.fields.find((f) => f.id === rows.preview) : undefined)
	/** Layout settings' Unread: the checkbox property that marks a row unread while it's checked. */
	const unreadField = $derived(rows.unread ? vm.source.fields.find((f) => f.id === rows.unread && f.type === 'checkbox') : undefined)
	const unread = (id: string) => !!unreadField && vm.cell(id, unreadField.id).value === true
	/** Layout settings' Initials: the property whose first letter stands in for a missing picture at the row's start. */
	const initialsField = $derived(rows.initials ? vm.source.fields.find((f) => f.id === rows.initials) : undefined)
	function initial(id: string): string {
		const f = initialsField
		if (!f) return ''
		return initialOf(f.primary ? vm.title(id) : formatValue(vm.cell(id, f.id).value, f))
	}
	/** Pictures that failed to load: their rows draw what a row with no picture draws, not a broken image. */
	const failed = new SvelteSet<string>()
	/** The title line's property, as text: a date short, as a mail list shows it (shortWhen). */
	function aside(id: string): string | undefined {
		if (!asideField) return undefined
		const v = vm.cell(id, asideField.id).value
		return isEmpty(v) ? undefined : ((asideField.type === 'date' && !vm.kind(asideField)?.def?.format && (rows.asideDate === 'age' ? shortAge(v, new Date(relativeClock.now)) : shortWhen(v))) || vm.format(v, asideField))
	}
	/** The preview line: the page's opening words, or a text property's. */
	function preview(id: string): string {
		if (rows.lines !== 3 || !rows.preview) return ''
		if (rows.preview === 'content') return previewText(previewBodyOf(vm.source, id))
		return previewField ? plainText(vm.cell(id, previewField.id).value) : ''
	}

	/**
	 * Every item in order, group headers and New buttons included, so the window (design rule 86)
	 * knows how tall what's above the screen is; each group draws its own drawn part (`win.span`).
	 */
	type Item = { key: string; kind: 'head' | 'row' | 'more' | 'new'; id?: string }
	/**
	 * Over a positional source (a paged or query source, far longer than what it holds) the list
	 * works from the count and the rows held: only the drawn rows are items, and the window's offsets
	 * are arithmetic (DataSource's `total`, `rowAt`, `positionOf`). Fixed for the view model.
	 */
	const positional = $derived(vm.positional)
	/** The New row after the rows, or after each group's: not while a search has matched nothing (NoMatches says so, and offers the way back). */
	const adds = $derived(!!vm.source.addRow && !searchMissed(vm))
	/** The groups by place: each one's heading, rows, Load more (`moreOf`) and New. */
	const order = $derived(vm.result.groups ? new GroupedOrder(vm.result.groups, (g) => (moreOf(g) ? 1 : 0) + (adds ? 1 : 0)) : null)
	/** Whether a group's Load more line counts among the items: not as rows come in parts (ViewModel.fills). */
	const moreOf = (g: RowGroup) => !positional && !g.collapsed && !!g.more
	const count = $derived(order ? order.count : positional ? vm.order.length : vm.result.rows.length + (vm.result.more ? 1 : 0) + (adds ? 1 : 0))
	let made = new Map<string, Item>()
	function itemAt(i: number): Item {
		if (order) {
			const { k, j } = order.at(i)
			const g = order.groups[k]
			if (j < 0) return remember({ key: `h\u0000${g.key}`, kind: 'head' })
			const after = j - rowsOf(g).length
			if (after >= 0) return remember(after === 0 && moreOf(g) ? { key: `m\u0000${g.key}`, kind: 'more' } : { key: `n\u0000${g.key}`, kind: 'new' })
			return remember({ key: `${g.key}\u0000${g.rows[j]}`, kind: 'row', id: g.rows[j] })
		}
		const { rows, more } = vm.result
		if (!positional && i >= rows.length) return remember(i === rows.length && more ? { key: 'm\u0000', kind: 'more' } : { key: 'n\u0000', kind: 'new' })
		const id = positional ? vm.order.at(i)! : rows[i]
		return remember({ key: `\u0000${id}`, kind: 'row', id })
	}
	/** The same object for an item while it's drawn, so it isn't drawn again. */
	function remember(it: Item): Item {
		const was = made.get(it.key)
		if (was) return was
		if (made.size > 4000) made = new Map()
		made.set(it.key, it)
		return it
	}
	/** Where an item is by its key: at once, never a look through the rows. */
	function placeOf(key: string): number {
		const cut = key.indexOf('\u0000')
		const a = key.slice(0, cut)
		const b = key.slice(cut + 1)
		if (!order) {
			if (positional) return vm.order.indexOf(b)
			const { rows, more } = vm.result
			if (!a) return placeOfRow(rows)(b)
			return b ? -1 : a === 'm' && more ? rows.length : a === 'n' && adds ? rows.length + (more ? 1 : 0) : -1
		}
		// A row (its group's key, then its id), else a group's heading, Load more or New.
		const k = order.group(a)
		const row = k < 0 ? -1 : order.rowIn(k, b)
		if (row >= 0) return row
		const g = order.group(b)
		if (g < 0) return -1
		if (a === 'h') return order.head(g)
		const [end, more] = [order.head(g) + 1 + rowsOf(order.groups[g]).length, moreOf(order.groups[g])]
		return a === 'm' && more ? end : a === 'n' && adds ? end + (more ? 1 : 0) : -1
	}
	/** The key a row is drawn by: in the first group that shows it. */
	function keyOfRow(id: string): string {
		if (!order) return `\u0000${id}`
		const k = order.firstGroupOf(id)
		return `${k < 0 ? '' : order.groups[k].key}\u0000${id}`
	}
	/** The key a row shows by first, undefined when it isn't listed (its groups are folded). */
	function shownKey(id: string): string | undefined {
		if (positional) return keyOfRow(id)
		const groups = vm.result.groups
		const g = groups ? groups.find((g) => !g.collapsed && placeInGroup(g.rows, id) >= 0) : placeOfRow(vm.result.rows)(id) >= 0 ? { key: '' } : undefined
		return g && `${g.key}\u0000${id}`
	}
	/** A group's rows' places, or an ungrouped list's. */
	function groupSpan(group: string, n: number): [number, number] {
		const k = order ? order.group(group) : -1
		const a = k < 0 ? 0 : order!.head(k) + 1
		return [a, a + n]
	}
	/** The space between items, which the window counts after each one so the gaps match (rule 86). */
	let gap = $state(2)
	$effect(() => {
		const items = root?.querySelector('.dv-items')
		if (items) gap = parseFloat(getComputedStyle(items).rowGap) || 0
	})
	const rowEstimate = () => (rows.inline ? 36 : oneLine ? 40 : card ? 40 + 18 * cardLines : rows.lines === 3 ? 86 : vm.listFields.length > 1 ? 58 : 40)
	/** Worked out once, not once a row. */
	const estimate = $derived(rowEstimate())
	// Each part would otherwise draw and repaint every row of a short layout (a search's first matches).
	const whileFilling = windowWhileFilling(() => vm, () => win)
	/** The list by place. */
	const listed = $derived.by((): Positional<Item> => {
		const n = positional ? count : vm.result.rows.length
		return { count, at: itemAt, indexOf: placeOf, estimate, odd: order ? order.odd(36, () => 36) : Array.from({ length: count - n }, (_, i) => [n + i, 36] as const) }
	})
	const win: RowWindow<Item> = new RowWindow<Item>(
		() => [],
		() => 0,
		{
			positional: () => (positional ? listed : null),
			whole: () => listed,
			// A short list draws every row, so the browser's own anchoring has no gap to hold: it keeps the place there.
			anchor: () => win.on,
			windowed: whileFilling.windowed,
			overscanNow: whileFilling.overscan,
		},
	)
	holdTopWhileFilling(() => vm, win)
	const place = keepPlace(() => vm, 'list', () => ({ win, keys: (id, group) => (id ? [`${group}\u0000${id}`, shownKey(id)] : [`h\u0000${group}`]), heads: '.dv-ghead' }))
	/**
	 * The groups near the screen, first to last: only their headings' counts roll as rows come. A
	 * count off the screen changes unseen, and rolling every heading's count on each part cost the
	 * page more than the part itself.
	 */
	const nearGroups = $derived.by((): [number, number] | null => {
		const n = win.count
		if (!order || !win.on || !n) return null
		const { start, end } = win.range
		const from = order.at(Math.min(start, n - 1)).k
		const last = order.at(Math.max(0, Math.min(end, n) - 1)).k
		return from < 0 || last < from ? null : [from, last]
	})
	// A server-paged source (sources/paged) fetches the rows near the screen. It never groups, so
	// each item is a row, at the same place as in vm.rows.
	$effect(() => {
		const s = vm.source
		if (!isPaged(s) || !positional) return
		const { start, end } = win.range
		s.want(start, end)
	})
	/** A row's element id, for the list's aria-activedescendant. */
	const itemDomId = (id: string) => `dv-item-${id}`
	// Focus stays on the list (a grid) as the arrows and clicks move the selection: it names the row
	// the keys are on (selected, else open), once that row is drawn, so a screen reader reads each row as it's reached.
	let active = $state<string | undefined>()
	$effect(() => {
		const id = vm.cursor
		void win.range
		void tick().then(() => (active = id && root?.querySelector(`[data-row-id="${CSS.escape(id)}"]`) ? itemDomId(id) : undefined))
	})
	// The opened card stays under the pointer as a page opening beside the view narrows it (rule 103).
	const hold = {
		id: () => vm.opened,
		find: (id: string) => root?.querySelector(`[data-row-id="${CSS.escape(id)}"]`),
		reveal: (id: string) => vm.reveal?.(id),
	}
	$effect(() => {
		// The cleanup clears this model, not the next one the prop already gives.
		const m = vm
		const reveal = (id: string) => {
			const key = shownKey(id)
			if (key !== undefined) return win.reveal(key, () => root?.querySelector(`[data-row-id="${CSS.escape(id)}"]`))
		}
		vm.reveal = reveal
		return () => {
			if (m.reveal === reveal) m.reveal = null
		}
	})
	// Drawn in place of a table beside its side peek, the open row shows where it sat in the table.
	$effect(() => {
		untrack(() => {
			const id = vm.opened
			const was = vm.handoff
			if (id && vm.layout !== vm.view.kind) void placeOpened(id, was?.id === id ? was.y : null)
		})
	})
	async function placeOpened(id: string, y: number | null) {
		const key = shownKey(id)
		const find = () => root?.querySelector(`[data-row-id="${CSS.escape(id)}"]`)
		if (key === undefined || !root) return
		await win.reveal(key, find)
		// A row the window wasn't drawing comes in with the scroll, a frame later.
		if (!find()) await new Promise(requestAnimationFrame)
		const el = find()
		if (el && y !== null) root.scrollTop += el.getBoundingClientRect().top - root.getBoundingClientRect().top - y
	}
</script>

{#snippet items(ids: string[], group: string, more: boolean)}
	{@const [a, b] = positional && !order ? [0, win.count] : groupSpan(group, ids.length)}
	{@const sp = win.span(a, b)}
	<div class="dv-items" role="rowgroup" data-drop-group={group}>
		{#if sp.top}<div class="dv-gap-top" style:height="{sp.top}px" aria-hidden="true"></div>{/if}
		{#each positional && !order ? win.visible.map((it) => it.id!) : win.on ? ids.slice(sp.start - a, sp.end - a) : ids as id (id)}
			{#if vm.isPending(id)}
			<!-- A row a server-paged source hasn't fetched yet (sources/paged): grey bars until it comes. -->
			<div class="dv-item dv-pending" class:fixed={!!rows.lines || rows.inline} role="row" aria-busy="true" data-row-id={id} data-testid="pending-row" {@attach win.on && win.measure(`${group}\u0000${id}`, gap)}>
				<div class="dv-main" role="gridcell"><span class="dv-pending-lines"><Skeleton width="45%" />{#if !oneLine}<Skeleton width="25%" height="0.625rem" />{/if}</span></div>
			</div>
			{:else}
			{@const framed = coverPicture(vm, id)}
			{@const pic = framed?.src && !failed.has(framed.src) ? framed.src : null}
			{@const ticked = checkField ? checkOf(id) : null}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<div class="dv-item" class:still={!win.on && !vm.sel.isRow(id) && vm.opened !== id} class:on={vm.showsSelected(id)} class:hiddenrow={hidden.has(id)} class:dimrow={!!vm.result.dim?.[id]} class:opened={vm.opened === id} class:fixed={!!rows.lines || rows.inline} class:wraps={titleLines === 2} class:card class:inline={rows.inline} class:folded class:ticks={canTick} class:single={oneLine || (!reserve && rows.lines !== 3)} class:headed={!!headline} class:yields={headline && !pills} class:unread={unread(id)} style:--dv-card-h={card && !rows.hideEmptyLines ? cardHeight : undefined} role="row" tabindex="-1" aria-selected={vm.sel.isRow(id)} id={itemDomId(id)} data-row-id={id} data-group={group} data-testid="list-item" {@attach win.on && win.measure(`${group}\u0000${id}`, gap)} onpointerdown={(e) => pressItem(e, vm, id, root, 'y')} oncontextmenu={(e) => menuItem(e, vm, id)} ondblclick={(e) => openItem(e, vm, id)}>
				<!-- The row's content is the kit's ListRow; this element is only what the view owns: the press, the selection, the rule. -->
				<div class="dv-main" class:nest={nests || !!checkField} class:checked={ticked === 'checked'} role="gridcell">
					<!-- A nested row's indent and toggle come before the whole row, so its properties line up under its title; then its checkbox. On a phone the toggle is at the row's end instead. -->
					{#if nests}<span class="dv-nest"><SubitemToggle {vm} {id} place="list" part={toggleAtEnd ? 'indent' : 'both'} /></span>{/if}
					{#if checkField && ticked}
						<span class="dv-nest dv-check-slot">
							{#if canTick}
								<CheckMark class="dv-row-check" checked={ticked === 'checked' ? true : ticked === 'between' ? 'mixed' : false} label={checkField.name} data-testid="list-check-box" ontoggle={(e) => (ticked === 'between' && checkField.type === 'choice' ? checkChoices(id)(e.currentTarget as HTMLElement) : tickRow(id))} onmenu={checkField.type === 'choice' ? checkChoices(id) : undefined} />
							{:else}<CheckMark class="dv-row-check" checked={ticked === 'checked' ? true : ticked === 'between' ? 'mixed' : false} label={checkField.name} data-testid="list-check-box" />{/if}
						</span>
					{/if}
					{#snippet thumb()}
						{@const letter = pic ? '' : initial(id)}
						<span class="dv-thumb" class:lead={rows.picture === 'start'} class:empty={!pic && !letter} data-lines={rows.lines ?? 2}>
							{#if pic}<img src={pic} alt="" draggable="false" style={vm.view.gallery.fit === 'cover' ? frameStyle(framed) : 'object-fit: contain;'} onerror={() => failed.add(pic)} />
							{:else if letter}<span class="dv-initial" aria-hidden="true" data-testid="list-initial">{letter}</span>{/if}
						</span>
					{/snippet}
					{#snippet headlineMark()}
						<span class="dv-head-fields"><ItemFields {vm} {id} fields={lineFields} line {placeholder} onplaceholder={setFromPlaceholder(id)} /></span>
						{@render unreadMark()}
					{/snippet}
					{#snippet titleUnder()}
						<span class="dv-line dv-title-under"><ItemTitle {vm} {id} lines={1} /></span>
					{/snippet}
					{#snippet unreadMark()}
						{#if unread(id)}<span class="dv-unread" role="img" aria-label="Unread" data-testid="list-unread-dot"></span>{/if}
					{/snippet}
					{#snippet fieldsLine(line: boolean)}
						{#if keepsLine(id)}<span class="dv-line" data-testid="list-line"><ItemFields {vm} {id} fields={lineFields} {line} {placeholder} onplaceholder={setFromPlaceholder(id)} /></span>{/if}
					{/snippet}
					{#snippet cardLine()}{@render fieldsLine(true)}{/snippet}
					{#snippet under()}
						{#if rows.lines === 3}
							<!-- Both lines are kept on every row, empty or not, as Mail keeps its preview lines (Hide empty lines lets them go). -->
							<span class="dv-lines">
								{@render fieldsLine(true)}
								{#if rows.preview && (!rows.hideEmptyLines || preview(id))}<span class="dv-preview" data-testid="list-preview">{preview(id)}</span>{/if}
							</span>
						{:else}{@render fieldsLine(rows.lines === 2)}{/if}
					{/snippet}
					<!-- At the end: no picture, no slot, an empty frame on most rows is noise. At the start the
					     slot stays, empty, so every title starts at the same place, unless no row has a picture. -->
					{#snippet inline()}
						<span class="dv-inline"><ItemFields {vm} {id} fields={lineFields} columns {placeholder} onplaceholder={setFromPlaceholder(id)} /></span>
						{#if cover && pic && rows.picture !== 'start'}{@render thumb()}{/if}
					{/snippet}
					<ListRow
						title={vm.title(id)}
						meta={aside(id)}
						metaAbove={rows.asidePlace === 'above'}
						{titleLines}
						preview={card ? preview(id) : undefined}
						lines={card ? cardLines : undefined}
						leading={lead ? thumb : undefined}
						trailing={rows.inline ? inline : cover && pic && rows.picture !== 'start' ? thumb : undefined}
						sub={headline ? titleUnder : card ? (reserve && hasValues(id) ? cardLine : undefined) : oneLine || (!keepsLine(id) && !(rows.lines === 3 && rows.preview && (!rows.hideEmptyLines || preview(id)))) ? undefined : under}
						mark={headline ? headlineMark : unreadField ? unreadMark : undefined}
						wrap={!rows.lines && !rows.inline && !headline}
						fixed={!!rows.lines || rows.inline || !!headline}>
						{#snippet titleContent()}
							{#if headline}<span class="dv-headline" data-testid="list-headline">{vm.format(vm.cell(id, headline.id).value, headline)}</span>
							{:else if renames}
								<!-- Layout settings' Click to rename: the title is a field (a click types in it), and Open sits right after it on hover. -->
								<span class="dv-title-line" class:editing={vm.renaming === id}>
									<RowIcon {vm} {id} class="dv-list-icon" size="var(--dv-list-icon-size)" place="list" toggle={false} />
									<ItemTitle {vm} {id} look="quiet" class="dv-title-field" lines={titleMax} />
									{#if vm.canOpen && vm.renaming !== id}
										<Button variant="outline" size="xs" class="dv-open h-6 gap-1.5 bg-background px-2 text-label font-medium text-muted-foreground" onclick={() => vm.open(id)} data-testid="open-item" data-search-skip {@attach shellTooltip({ text: openTip(vm.view), keys: '⌘↵' })}><ParasolIcon name="lucide:panel-right-open" class="size-3.5" />Open</Button>
									{/if}
								</span>
							{:else}<span class="dv-title-line"><RowIcon {vm} {id} class="dv-list-icon" size="var(--dv-list-icon-size)" place="list" toggle={false} /><ItemTitle {vm} {id} lines={titleMax} /></span>{/if}
						{/snippet}
					</ListRow>
					{#if toggleAtEnd}<span class="dv-nest"><SubitemToggle {vm} {id} place="list" part="toggle" /></span>{/if}
				</div>
			</div>
			{/if}
		{/each}
		{#if sp.bottom}<div style:height="{sp.bottom}px" aria-hidden="true"></div>{/if}
		{#if more}
			<!-- The view's load limit keeps rows back (ViewConfig.loadLimit): Load more, in a row and cell of its own as New is. -->
			<div class="dv-new-row" role="row" data-testid="load-more-row"><div role="gridcell">
				<LoadMore {vm} group={vm.result.groups ? group : undefined} class="dv-new w-full justify-start" />
			</div></div>
		{/if}
		{#if adds}
			<!-- In a row and cell of its own, so the grid always owns a row (axe aria-required-children). -->
			<div class="dv-new-row" role="row"><div role="gridcell">
				<Button variant="ghost" size="sm" class={['dv-new w-full justify-start gap-1.5 font-normal text-muted-foreground', vm.empty && 'dv-mock']} onclick={() => (group ? vm.addRowIn(group) : vm.addRow())} data-parasol-row-button data-testid="list-new"><ParasolIcon name="lucide:plus" class="size-3.5" />{vm.empty ? `Add ${vm.words.row}` : vm.words.add}</Button>
			</div></div>
		{/if}
	</div>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div bind:this={root} class="dv-list parasol-scroll-inset" class:column={rows.column} class:ages={rows.asideDate === 'age'} class:ticked={!!checkField} class:hangs class:nests style:--dv-new-in={nests && !toggleAtEnd && !hangs ? 'var(--parasol-space-6)' : undefined} role="grid" aria-label="List" aria-multiselectable="true" aria-activedescendant={active} tabindex="0" data-focus-park onkeydown={(e) => (triageKey(e, vm) || itemKey(e, vm)) && e.preventDefault()} oncopy={(e) => itemCopy(e, vm)} data-testid="list" {@attach markScrolls()} {@attach paneEnd()} {@attach marquee(vm)} {@attach holdsTouch} {@attach win.scroller} {@attach place} {@attach searchScrollsToTop(vm.view.search)} {@attach keepInPlace(hold)} {@attach listFade(edgeFadeOptions(vm.edgeFade))}>
	{#if heading?.()}
		<div role="row"><div class="dv-heading" role="gridcell">{@render heading()?.()}</div></div>
	{/if}
	<div class="dv-start" {@attach win.body}></div>
	<div class="dv-start" style:margin-block-start={win.shift ? `${win.shift}px` : null}></div>
	<!-- Why there's nothing, above New (so it's read first). -->
	<!-- Also when grouped: a view whose groups are all empty (and hidden) would otherwise draw nothing (as Table does). -->
	{#if !(positional ? vm.order.length : vm.result.rows.length) && !vm.empty}
		<div role="row"><div class="dv-empty" role="gridcell"><NoMatches {vm} /></div></div>
	{/if}
	{#if vm.result.groups}
		{#each vm.result.groups as g, k (g.key)}
			<!-- Each part brings a new object for every group; these hold what the heading and rows read,
			     so a group whose label, count or rows didn't change does no work. -->
			{@const key = g.key}
			{@const label = g.label}
			{@const hue = g.hue as Hue | undefined}
			{@const count = rowCount(g)}
			{@const measure = g.measure}
			{@const collapsed = g.collapsed}
			{@const groupRows = g.rows}
			{@const more = !!g.more}
			{@const many = g.rows.length > 1}
			<!-- The group itself is only layout; its heading is a row of the grid with one cell, so every
			     child of the grid is a row or a rowgroup (axe aria-required-children). -->
			<section class="dv-group" role="presentation" data-testid="list-group" data-flip-key="group:{key}">
				<div class="dv-ghead" role="row"><div role="gridcell">
					<GroupHeader {label} {hue} {count} {measure} {collapsed} roll={!nearGroups || (k >= nearGroups[0] && k <= nearGroups[1])} ontoggle={() => vm.toggleGroup(key)} data-testid="group-{key}">
						{#snippet actions()}
							{#if vm.source.addRow}
								<Button variant="ghost" size="icon-sm" class="text-muted-foreground" aria-label="New in {label}" onclick={() => (key ? vm.addRowIn(key) : vm.addRow())} data-testid="group-add" {@attach shellTooltip({ text: 'New in this group' })}><ParasolIcon name="lucide:plus" class="size-4" /></Button>
							{/if}
							{#if vm.canSortOnce && many}
								<!-- The group's ⋯ menu: Sort once its items. -->
								<DropdownMenu.Root>
									<DropdownMenu.Trigger>
										{#snippet child({ props })}
											<Button {...props} variant="ghost" size="icon-sm" class="text-muted-foreground" aria-label="More for {label}" data-testid="group-menu" {@attach shellTooltip({ text: 'More' })}><ParasolIcon name="lucide:ellipsis" class="size-4" /></Button>
										{/snippet}
									</DropdownMenu.Trigger>
									<DropdownMenu.Content align="start" class="min-w-52">
										<SortOnceItems {vm} scope={{ group: key }} label="Sort items" testid="group-sort" />
									</DropdownMenu.Content>
								</DropdownMenu.Root>
							{/if}
						{/snippet}
					</GroupHeader>
				</div></div>
				{#if !collapsed}{@render items(groupRows, key, more)}{/if}
			</section>
		{/each}
		{#if vm.canAddGroup}<div class="dv-new-group" role="row"><div role="gridcell"><NewGroup {vm} class="w-full justify-start" /></div></div>{/if}
	{:else}
		{@render items(vm.result.rows, '', !!vm.result.more)}
	{/if}
</div>
<ScrollPopout {win} {vm} rowOf={(it) => (it.kind === 'row' ? it.id : undefined)} />
<!-- Edit property and the bulk bar's buttons open their editor here, wherever the view is placed. -->
<BulkEditor {vm} />

<style>
	/* A row a paged source hasn't fetched yet: its title's and its line's bars, at the row's height. */
	.dv-pending-lines {
		display: flex;
		flex: 1;
		flex-direction: column;
		justify-content: center;
		gap: var(--parasol-space-2);
		min-height: var(--parasol-space-6);
		padding: var(--parasol-space-2);
	}
	/* The list holds the focus for its keys (data-focus-park): the selected items show where they are, and the keyboard ring goes on them (views.css). */
	.dv-list {
		/* Holds the copies of items that leave as they fade (motion/reorder). */
		position: relative;
		height: 100%;
		overflow: auto;
		/* The scrollbar's room is kept while it's away, so the pictures at the rows' end don't move
		   sideways when it comes and goes. */
		scrollbar-gutter: stable;
		/* What a row shows starts and ends on the page's gutters, as the toolbar's title and icons do,
		   at every width; its fill hangs out past them by the row's own padding. */
		--dv-row-inset: var(--parasol-space-2);
		/* From a row's fill to where its text starts. */
		--dv-row-start: var(--dv-row-inset);
		--dv-side-min: calc(var(--parasol-gutter) - var(--dv-row-inset));
		--dv-side-end-min: calc(var(--parasol-gutter-end) - var(--dv-row-inset));
		--dv-side: var(--dv-side-min);
		--dv-side-end: var(--dv-side-end-min);
		padding-block: var(--parasol-space-2) var(--parasol-space-6);
		padding-inline: var(--dv-side) calc(var(--dv-side-end) - var(--dv-gutter, 0px));
	}
	/* ListRows.column: as wide as the column at most, the room left over split between the sides. */
	.dv-list.column {
		--dv-side: max(var(--dv-side-min), (100% - var(--parasol-list-column, 44rem)) / 2);
		--dv-side-end: max(var(--dv-side-end-min), (100% - var(--parasol-list-column, 44rem)) / 2);
	}
	/* Toggles in the margin (`hangs`): a row's fill reaches back over its toggle (its 20px and the
	   4px after it), and what's after the toggle stays on the edge it had. A level steps in by a
	   checkbox's column, so a sub-item's toggle sits under its parent's box. */
	.dv-list.hangs {
		--dv-row-start: var(--parasol-space-6);
		--dv-sub-step: var(--parasol-space-6);
		--dv-side: var(--parasol-space-1);
	}
	.dv-list.hangs.column {
		--dv-side: max(var(--parasol-space-1), (100% - var(--parasol-list-column, 44rem)) / 2 + var(--dv-row-inset) - var(--dv-row-start));
	}
	.dv-list.hangs .dv-item {
		padding-inline-start: var(--dv-row-start);
	}
	/* The toggle's own room, before the box or title. */
	.dv-list.hangs.nests .dv-item {
		padding-inline-start: 0;
	}
	/* An age ("10m", "3d") needs little of the room a date keeps, so the title gets it. */
	.dv-list.ages {
		--parasol-list-meta-width: 2em;
	}
	/* The app's heading over the rows (ViewHost `heading`), on the rows' own text edge. */
	.dv-heading {
		padding: var(--parasol-space-3) var(--dv-row-inset) var(--parasol-space-5) var(--dv-row-start);
	}
	/* Where the kit draws the scrollbar, its kept gutter is part of the end's inset (as the
	   calendar's is): the end's room is no wider for it. */
	@supports selector(::-webkit-scrollbar) {
		.dv-list {
			--dv-gutter: var(--parasol-scrollbar-gutter);
		}
	}
	/* Nothing to scroll: no room is kept for a scrollbar, and both sides are even (paneEnd). */
	.dv-list:global([data-pane-end='even']) {
		scrollbar-gutter: auto;
		--dv-gutter: 0px;
	}
	/* No rubber band, only while it scrolls (markScrolls): a list grown to its rows inside a page
	   that scrolls must not end the wheel there. */
	.dv-list:global([data-scrolls-y]) {
		overscroll-behavior-y: none;
	}
	.dv-list:global([data-scrolls-x]) {
		overscroll-behavior-x: none;
	}
	/* Where the rows start, and what the window moves them all by (RowWindow `shift`): boxes of their own, so no margin runs into another. */
	.dv-start {
		display: flow-root;
	}
	.dv-group {
		margin-bottom: var(--parasol-space-4);
	}
	/* A group's heading stays at the top while its items scroll under it, until the next group's
	   pushes it off; the list's top padding scrolls away above it. */
	.dv-ghead {
		position: sticky;
		top: calc(-1 * var(--parasol-space-2));
		z-index: 2;
		/* Sticky: its padded background hides rows scrolling under it. Its chevron starts where the
		   rows' text does: the fold button's own padding and border are counted in. */
		padding-block: var(--parasol-space-1-5);
		padding-inline: calc(var(--dv-row-start) - var(--parasol-space-1) - 1px) var(--dv-row-inset);
		margin-block-start: calc(-1 * var(--parasol-space-1-5));
		background: var(--background);
	}
	/* Items are set apart by space, not rules: a little air between
	   them, and room inside each for its fill on hover and selection. */
	.dv-items {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-0-5);
	}
	/* The rows above the screen: each counts the space after it already. */
	.dv-gap-top {
		margin-block-end: calc(-1 * var(--parasol-space-0-5));
	}
	/* The row around a ListRow: ListPane's row (its side padding, radius and hover), at the height its lines need. */
	.dv-item {
		position: relative;
		padding: var(--parasol-list-row-pad, var(--parasol-space-2-5)) var(--dv-row-inset);
		border-radius: var(--parasol-radius-6);
		user-select: none;
		cursor: default;
	}
	@media (hover: hover) {
		.dv-item:hover:not(.on) {
			background: var(--parasol-tint-hover);
		}
	}
	/* ListRows.inline: the properties at the row's end, one line, cut to fit; the title keeps the room it needs first. */
	.dv-inline {
		display: flex;
		min-width: 0;
		/* The trail sizes to its content, so a share of it would shrink to nothing: a set most instead. */
		max-width: 24rem;
		overflow: hidden;
		color: var(--muted-foreground);
	}
	/* A nested row's indent and toggle (SubitemToggle) and the checkbox, in columns before the row, centered on the title's first line. */
	.dv-main.nest {
		display: flex;
		align-items: flex-start;
	}
	.dv-main.nest > :global(.parasol-list-item) {
		flex: 1;
	}
	.dv-nest {
		display: flex;
		align-items: center;
		flex: none;
		/* The title line's own height, so the two centers meet. */
		min-height: 1lh;
	}
	/* With the date above the title (ListRows.asidePlace), the toggle and the box stay with the title. */
	.dv-main:has(:global(.parasol-list-item-meta[data-above])) > .dv-nest {
		margin-block-start: calc(var(--parasol-leading-caption) + 0.25rem);
	}
	/* Layout settings' Checkbox: the box in its own column, the title's gap after it. */
	.dv-check-slot {
		margin-inline-end: var(--parasol-space-2-5);
	}
	/* Under a finger the box is pressed anywhere in the row's first 44px, down and across, drawn as
	   before. All of it is inside the row (whose paint may be contained), so it never reaches the next
	   row's box, and a row of one line is as tall as the target. */
	@media (pointer: coarse) {
		.dv-item.ticks {
			--dv-row-pad: var(--parasol-list-row-pad, var(--parasol-space-2-5));
			min-height: var(--parasol-touch-target);
			padding-block: var(--dv-row-pad);
		}
		.dv-item.ticks.single {
			--dv-row-pad: max(var(--parasol-space-2-5), (var(--parasol-touch-target) - var(--parasol-leading-body)) / 2);
			padding-block: var(--dv-row-pad);
		}
		.dv-item :global(button.dv-row-check) {
			position: relative;
		}
		/* From inside the box's 1px border. */
		.dv-item :global(button.dv-row-check)::after {
			content: '';
			position: absolute;
			top: calc(-1px - var(--dv-row-pad));
			left: calc(-1px - var(--dv-row-inset));
			width: var(--parasol-touch-target);
			height: var(--parasol-touch-target);
		}
		/* A nested row's toggle, before the box on a tablet, keeps its own room. */
		.dv-nest :global(.dv-sub-toggle) {
			position: relative;
			z-index: 1;
		}
	}
	/* A checked row: struck through and quieter, its values faded (Things, Todoist). */
	.dv-item .dv-main.checked :global(.parasol-list-item-title) {
		color: var(--muted-foreground);
		text-decoration: line-through;
	}
	.dv-main.checked :global(.dv-line),
	.dv-main.checked :global(.dv-inline) {
		opacity: 0.6;
	}
	/* A row's title is body text, as a table's, a board's and a gallery's titles and the page's own
	   title are: the strongest rung is for headings and the selected sidebar item, and in a theme
	   whose strongest text can only reach its contrast floor near white (Gruvbox Dark, Nord Dark,
	   Aqua Dark) it would lose the theme's tint beside the rest of the text. */
	.dv-item :global(.parasol-list-item-title) {
		color: var(--foreground);
	}
	/* The line under the title: kept one line tall on every row, a row with no value too, so the
	   rows are one height. 1lh at the values' size, the height of a line of text or of pills. */
	.dv-line {
		display: flex;
		align-items: center;
		min-width: 0;
		max-width: 100%;
		min-height: 1lh;
		font-size: var(--parasol-type-label);
	}
	/* One line folded into two, and a card: the values have the row's whole width, so a date isn't cut to half of its own. */
	.dv-item:is(.folded, .card) .dv-line {
		flex: 1;
	}
	/* ListRows.headline: the property the row leads with, cut to fit, the row's values after it. */
	.dv-headline {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* The values sit right after the headline, not at the end of its room. */
	.dv-item.headed :global(.parasol-list-item-title) {
		flex: 0 1 auto;
	}
	/* Short of room, pills stay whole and the headline is cut, but keeps the larger part of the line. */
	.dv-item.headed :global(.parasol-list-item-mark) {
		max-width: 60%;
	}
	/* Text (a date, a name) is cut before the headline is: who it is matters more. */
	.dv-item.headed.yields :global(.parasol-list-item-mark) {
		flex: 0 1000 auto;
		min-width: 0;
		max-width: none;
	}
	.dv-head-fields {
		display: flex;
		align-items: center;
		min-width: 0;
		font-size: var(--parasol-type-label);
	}
	/* A pill here follows the headline, so it has no edge to hang past. */
	.dv-head-fields :global(.dv-fields) {
		--dv-pill-hang: 0px;
	}
	.dv-title-under {
		flex: 1;
		color: var(--muted-foreground);
	}
	/* Click to rename: the title sits at its own width, Open right after it, both on the first line. */
	.dv-title-line {
		--dv-list-icon-size: 1.25em;
		display: flex;
		align-items: flex-start;
		gap: var(--parasol-space-1-5);
		min-width: 0;
	}
	/* The page icon is centered on the title's first line (it's shorter than the line): it takes the
	   line's height to measure 1lh by, and its own size is RowIcon's. The line's gap spaces it. */
	.dv-title-line > :global(.dv-list-icon) {
		margin-inline-end: 0;
		line-height: inherit;
		margin-block: calc((1lh - var(--dv-list-icon-size)) / 2);
	}
	.dv-title-line > :global(.dv-title-field) {
		flex: 0 1 auto;
		min-width: 0;
	}
	.dv-title-line.editing > :global(.dv-title-field) {
		flex: 1;
	}
	/* 24px tall (WCAG 2.5.8), centred on the title's first line; shown while the pointer is on the row. */
	.dv-title-line :global(.dv-open) {
		flex: none;
		margin-block: -2px;
		opacity: 0;
		pointer-events: none;
	}
	/* New sits where the next row will: its icon in the first column (the checkboxes', after a nested
	   list's toggles; --dv-new-in), its label where the titles start. The border counts in the padding. */
	.dv-list :global(.dv-new.dv-new) {
		/* Under a finger, its target (DesktopShell). */
		min-height: var(--parasol-finger, 0px);
		padding-inline: calc(var(--dv-row-start) + var(--dv-new-in, 0px) - 1px) var(--dv-row-inset);
	}
	.dv-list.ticked :global(.dv-new > svg) {
		margin-inline: 1px calc(var(--parasol-space-1) + 1px);
	}
	.dv-new-group {
		padding-inline-start: 0;
	}
	.dv-item:hover .dv-title-line :global(.dv-open),
	.dv-title-line :global(.dv-open:focus-visible) {
		opacity: 1;
		pointer-events: auto;
	}
	/* Without a hover to bring it up it always shows, as the table's does: iPhone's Safari spends a first tap on showing what :hover reveals. */
	@media (hover: none) {
		.dv-title-line :global(.dv-open) {
			opacity: 1;
			pointer-events: auto;
		}
	}
	/* A drag held over the middle of a row: what's held goes into it, as its sub-items (parts/item-drag.ts INTO). */
	.dv-item:global(.parasol-drop-into) {
		background: color-mix(in oklab, var(--primary) 12%, var(--background));
		box-shadow: inset 0 0 0 2px var(--primary);
	}
	.dv-item.on {
		background: color-mix(in oklab, var(--parasol-selected-hue, var(--primary)) var(--parasol-selected-mix, 14%), var(--background));
	}
	.dv-item.opened:not(.on) {
		background: color-mix(in oklab, var(--primary) var(--parasol-opened-mix, 6%), var(--background));
	}
	/* Off screen, an item that isn't selected or open isn't styled or laid out until it scrolls near:
	   a move among 1,000 items costs the ones on screen. */
	.dv-item.still {
		content-visibility: auto;
		contain-intrinsic-size: auto calc(var(--parasol-space-12) + var(--parasol-space-2));
	}
	/* ListRows.inline: one line, as tight as Notion's list (about 34 px a row). */
	.dv-item.inline {
		padding-block: var(--parasol-space-1);
	}
	/* A set number of lines: the title is one line, cut by the letter ("Tom Beck…"), not by the word. */
	.dv-item.fixed:not(.wraps) :global(.dv-title-text) {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* A card: every row as tall as the tallest it can be, so the list's rows are one height (with Hide empty lines, as tall as its own text). */
	.dv-item.card :global(.parasol-list-item-text) {
		min-height: var(--dv-card-h, 0);
	}
	/* Unread (Layout settings' Unread): a bolder title, and a dot at its end in the mark's room. */
	.dv-item.unread :global(.parasol-list-item-title) {
		font-weight: 600;
	}
	.dv-unread {
		width: var(--parasol-space-2);
		height: var(--parasol-space-2);
		border-radius: 50%;
		background: var(--primary);
	}
	/* A parent the filters leave out, shown for a sub-item that passes: greyed, less than a hidden row so its text stays readable. */
	.dv-item.dimrow {
		opacity: var(--parasol-dim-row-opacity);
	}
	.dv-item.hiddenrow {
		opacity: 0.55;
	}
	.dv-thumb {
		display: grid;
		place-items: center;
		flex-shrink: 0;
		width: var(--parasol-space-12);
		height: var(--parasol-space-9);
		border-radius: var(--parasol-radius-4);
		background: var(--muted);
		overflow: hidden;
	}
	/* At the row's start it's square, as tall as the row's text (an avatar in a contacts list, a
	   thumbnail in a files list). */
	.dv-thumb.lead {
		--dv-thumb: var(--parasol-space-9);
		width: var(--dv-thumb);
		height: var(--dv-thumb);
	}
	.dv-thumb.lead.empty {
		background: none;
	}
	.dv-thumb.lead[data-lines='1'] {
		--dv-thumb: var(--parasol-space-6);
	}
	.dv-thumb.lead[data-lines='3'] {
		--dv-thumb: var(--parasol-space-12);
	}
	/* No picture: the Initials property's first letter on the slot's quiet fill, as a mail app draws a
	   sender with no photo (ChatMessage's initial, at the slot's size). */
	.dv-initial {
		color: var(--muted-foreground);
		font-size: calc(var(--dv-thumb) * var(--parasol-glyph-ratio-initial));
		font-weight: 600;
		line-height: 1;
	}
	/* Three lines: the properties, then the preview, each one line cut to fit. */
	.dv-lines {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		flex: 1;
		min-width: 0;
	}
	.dv-preview {
		min-height: 1lh;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
	.dv-thumb img {
		width: 100%;
		height: 100%;
		display: block;
	}
	/* Nothing yet: Add row is a row of its own, an item's height and shape, where the first item will
	   go (design rule 91): round like an item, and no rule under it, since there's no item below to
	   divide it from. */
	.dv-new-row :global(.dv-mock) {
		height: calc(var(--parasol-space-12) + var(--parasol-space-2));
		border-radius: var(--parasol-radius-6);
	}
</style>
