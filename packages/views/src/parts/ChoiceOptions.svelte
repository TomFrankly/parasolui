<!--
  A choice or multi-choice property's options, in Edit property (PropertyEditor): everything about
  them in one place, as Notion's select property does. Each option is a pill in its color; a ⋯ menu
  on hover renames it, makes it the default, recolors it, moves it to a group and deletes it. With
  Sort set to Manual each row has a grip to drag it into place, into another group too; A → Z and
  Z → A keep the options sorted by name (Field.optionSort), so there's nothing to drag.

  Groups (Notion's status groups) are headings over their options, each with its own ⋯ menu
  (rename, color, Counts as, move up or down, delete) and a + that adds an option in it. Counts as
  (single choice only) says what the group shows as when a list draws the property as a checkbox. Options in no group
  come first. Every change goes straight to the source (updateField), one undo step each.
-->
<script lang="ts">
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { Button } from '@parasolui/ui/button'
	import { Input } from '@parasolui/ui/input'
	import { Tag } from '@parasolui/ui/tag'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { dragFrom, dropIndex } from '@parasolui/ui/drag'
	import { HUES, type Hue } from '@parasolui/tokens/hues'
	import { CheckMark } from '@parasolui/ui/value'
	import { sortOptions, type CheckState, type Choice, type ChoiceGroup, type Field } from '../core/model'
	import { optionOf } from '../core/types'
	import { newId } from '../core/view'
	import { choiceHue } from '../hue'
	import type { ViewModel } from '../view-model.svelte'
	import { liftGhost } from './ghost'
	import { RowWindow } from '@parasolui/ui/list'
	import { scrollParent } from '../embed/layout'
	import { untrack } from 'svelte'
	import { panelField, quietIcon } from './button-looks'

	let {
		vm,
		field: f,
	}: {
		/** The view whose source the options are written to. */
		vm: ViewModel
		/** The choice or multi-choice property. */
		field: Field
	} = $props()

	const s = $derived(vm.source)
	const options = $derived(f.options ?? [])
	const groups = $derived(f.optionGroups ?? [])
	const manual = $derived(!f.optionSort || f.optionSort === 'manual')
	/** The group an option is in, if it's still one of the groups. */
	const groupIds = $derived(new Set(groups.map((g) => g.id)))
	const groupOf = (o: Choice) => (o.group && groupIds.has(o.group) ? o.group : undefined)
	/** A line of the list: a group's heading, an option (`in`: its group), or the field that adds one to a group. */
	type Line = { key: string; option?: Choice; in?: string; group?: ChoiceGroup; adds?: boolean }
	/** What the list shows: options in no group, then each group with its options. */
	const sections = $derived.by(() => {
		const first = { group: undefined as ChoiceGroup | undefined, lines: [] as Line[] }
		const by = new Map<string | undefined, Line[]>([[undefined, first.lines]])
		const rest = groups.map((group) => {
			const lines: Line[] = []
			by.set(group.id, lines)
			return { group: group as ChoiceGroup | undefined, lines }
		})
		for (const o of options) {
			const g = groupOf(o)
			by.get(g)!.push({ key: `${g ?? ''}/${o.id}`, option: o, in: g })
		}
		return [first, ...rest]
	})

	const colorName = (h: Hue) => h[0].toUpperCase() + h.slice(1)
	const freeHue = () => HUES.find((h) => !options.some((x) => x.hue === h)) ?? 'gray'

	/** Writes the options (in the order the list shows, then sorted as the property keeps them) and any other change, as one step. */
	function save(list: Choice[], more: Partial<Field> = {}) {
		const order = [...list.filter((o) => !groupOf(o)), ...groups.flatMap((g) => list.filter((o) => groupOf(o) === g.id))]
		s.updateField?.(f.id, { options: sortOptions(order, f.optionSort), ...more })
	}
	const change = (o: Choice, patch: Partial<Choice>) => save(options.map((x) => (x.id === o.id ? { ...x, ...patch } : x)))
	function moveToGroup(o: Choice, group: string | undefined) {
		const { group: _, ...rest } = o
		save(options.map((x) => (x.id === o.id ? { ...rest, ...(group ? { group } : {}) } : x)))
	}
	function remove(o: Choice) {
		save(
			options.filter((x) => x.id !== o.id),
			f.defaultOption === o.id ? { defaultOption: undefined } : {},
		)
		vm.tell(`Deleted ${o.label}`)
	}

	// Rename in place: the pill becomes a field until Enter or leaving it.
	let renaming = $state<string | null>(null)
	let draft = $state('')
	function startRename(id: string, label: string) {
		renaming = id
		draft = label
	}
	function commitRename() {
		const id = renaming
		renaming = null
		const label = draft.trim()
		if (!id || !label) return
		const o = options.find((x) => x.id === id)
		// Two options with one name can't be told apart by typing, pasting or importing it.
		if (o && options.some((x) => x.id !== id && x.label.toLowerCase() === label.toLowerCase())) return vm.tell(`There's an option called ${label} already`, null)
		if (o && label !== o.label) change(o, { label })
		const g = groups.find((x) => x.id === id)
		if (g && label !== g.label) s.updateField?.(f.id, { optionGroups: groups.map((x) => (x.id === id ? { ...x, label } : x)) })
	}
	const focus = (el: HTMLInputElement) => {
		el.focus()
		el.select()
	}

	// Add an option: at the end (or in its sorted place), in no group or in the group whose + was used.
	// '' is the list's own row at the end; a group's id is the row its + opens under it.
	let adding = $state<string | null>(null)
	let newOption = $state('')
	const startAdding = (key: string) => ((adding = key), (newOption = ''))
	function add(label: string, group?: string) {
		const l = label.trim()
		if (!l) return
		if (options.some((o) => o.label.toLowerCase() === l.toLowerCase())) return vm.tell(`There's an option called ${l} already`, null)
		save([...options, { id: newId('opt'), label: l, hue: freeHue(), ...(group ? { group } : {}) }])
	}

	// Groups.
	function addGroup() {
		const g: ChoiceGroup = { id: newId('group'), label: `Group ${groups.length + 1}`, hue: 'gray' }
		s.updateField?.(f.id, { optionGroups: [...groups, g] })
		startRename(g.id, g.label)
	}
	const setGroups = (list: ChoiceGroup[]) => s.updateField?.(f.id, { optionGroups: list.length ? list : undefined })
	/**
	 * Counts as (ChoiceGroup.counts), on a choice field's groups: what a row in the group shows as when
	 * a list draws the property as a checkbox. One group each counts as Unchecked and as Checked, so
	 * picking one for a group takes it from the group that had it.
	 */
	const COUNTS: { value: CheckState | ''; label: string }[] = [
		{ value: '', label: 'None' },
		{ value: 'unchecked', label: 'Unchecked' },
		{ value: 'between', label: 'In between' },
		{ value: 'checked', label: 'Checked' },
	]
	function setCounts(g: ChoiceGroup, v: string) {
		const to = (v || undefined) as CheckState | undefined
		const sole = to === 'unchecked' || to === 'checked'
		setGroups(groups.map((x) => {
			if (x.id === g.id) return to ? { ...x, counts: to } : (({ counts: _, ...rest }) => rest)(x)
			if (sole && x.counts === to) return (({ counts: _, ...rest }) => rest)(x)
			return x
		}))
	}
	const countsLabel = (c: CheckState) => COUNTS.find((o) => o.value === c)!.label
	function moveGroup(g: ChoiceGroup, by: number) {
		const i = groups.indexOf(g)
		const to = i + by
		if (to < 0 || to >= groups.length) return
		const list = [...groups]
		list.splice(i, 1)
		list.splice(to, 0, g)
		setGroups(list)
	}
	/** Deletes a group; its options stay, in no group. */
	function removeGroup(g: ChoiceGroup) {
		const run = () => {
			setGroups(groups.filter((x) => x.id !== g.id))
			s.updateField?.(f.id, { options: options.map(({ group, ...o }) => (group && group !== g.id ? { ...o, group } : o)) })
		}
		if (s.transact) s.transact('Delete group', run)
		else run()
	}

	// Drag to reorder (Manual only): a row dropped before another takes that row's place and group;
	// dropped on a group's heading, it goes last in the group above it.
	let box = $state<HTMLElement>()
	let drag = $state<{ id: string; y: number } | null>(null)

	const lines = $derived(sections.flatMap(({ group, lines }): Line[] => (group ? [{ key: `#${group.id}`, group }, ...lines, ...(adding === group.id ? [{ key: `+${group.id}`, group, adds: true }] : [])] : lines)))
	// A long list draws the lines near the screen, and wherever they are, the ones that have had the
	// focus, the one being renamed or added to, and the one being dragged. A popover's focus trap goes
	// back to its first field when the last thing it saw focused leaves the page, and it doesn't see
	// the focus move while a menu is open: so a line that had the focus stays.
	/** A line's height (space-7), the space between lines (gap) and above a heading, px. */
	const LINE_H = 28
	const GAP = 2
	const ABOVE_GROUP = 8
	const after = (l: Line) => GAP + (l.group && !l.adds ? ABOVE_GROUP : 0)
	/** The options and groups that have had the focus, and the one being dragged, by id. */
	let focused = $state.raw<string[]>([])
	let dragged = $state<string | null>(null)
	/** The last one focused or pressed: where Tab goes on from. */
	let place = $state<string | null>(null)
	const idAt = (e: Event) => {
		const line = (e.target as HTMLElement).closest<HTMLElement>('[data-option-row], [data-group-row]')
		return line?.dataset.optionRow ?? line?.dataset.groupRow
	}
	function onfocusin(e: FocusEvent) {
		const id = idAt(e)
		// A tick later: a line focused while the list is being drawn can't set state then.
		if (id !== undefined)
			queueMicrotask(() => {
				place = id
				if (!focused.includes(id)) focused = [...focused, id]
			})
	}
	/** The line of a group or an option, by its id. */
	function lineOf(id: string) {
		if (groupIds.has(id)) return `#${id}`
		const o = optionOf(f, id)
		return o ? `${groupOf(o) ?? ''}/${id}` : null
	}
	const pins: (string | null)[] = $derived.by(() => {
		if (!win.on) return []
		// Tab goes from one line drawn to the next: into the list by its first or last line, and on from where it was by the one beside that.
		const at = place === null ? -1 : win.keyIndex(lineOf(place) ?? '')
		const beside = at < 0 ? [] : [at - 1, at, at + 1].map((i) => lines[i]?.key ?? null)
		return [lines[0].key, lines[lines.length - 1].key, ...beside, ...[...focused, dragged, renaming].map((id) => (id === null ? null : lineOf(id))), adding ? `+${adding}` : null]
	})
	const win: RowWindow<Line> = new RowWindow<Line>(() => lines, (l) => LINE_H + after(l), { pins: () => pins })
	/** Nothing scrolls around the list (an app's own page): then every line is drawn. */
	let scrolls = $state(true)
	const parts = $derived(scrolls ? win.parts : lines.map((l) => ({ key: l.key, item: l })))
	// Where the list is in what scrolls, read before a list that has grown long is first drawn in
	// part: drawn for a place not known yet, it would show other lines for a layout, and the
	// browser would keep the scroll position by those.
	$effect.pre(() => {
		if (!win.on || !box) return
		untrack(() => {
			const sc = scrollParent(box!)
			scrolls = !!sc
			if (!sc) return
			win.scrollTop = sc.scrollTop
			win.viewH = Math.min(sc.clientHeight, window.innerHeight)
			win.origin = box!.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - sc.clientTop
		})
	})
	const windowed = (el: HTMLElement) => {
		const sc = scrollParent(el)
		scrolls = !!sc
		if (!sc) return
		const was = sc.style.overflowAnchor
		const offScroll = win.scroller(sc)
		// Untracked: the window reads and sets where the list starts as it places itself. After the
		// scroller, which it measures from.
		const offBody = untrack(() => win.body(el))
		const press = (e: Event) => (place = idAt(e) ?? place)
		el.addEventListener('pointerdown', press)
		return () => {
			el.removeEventListener('pointerdown', press)
			offBody()
			offScroll()
			sc.style.overflowAnchor = was
		}
	}
	// As the options change under a scroll, a browser keeps the first line on the screen where it is (scroll
	// anchoring). A long list may not have that line drawn after the change, or only a line that's drawn
	// wherever it goes, which the browser would follow there: so it keeps the line's place itself.
	const anchors = typeof CSS !== 'undefined' && !!CSS.supports?.('overflow-anchor', 'auto')
	let last: { lines: Line[]; on: boolean } | null = null
	/** The options on the screen as the list changes, and where they sat. */
	let held: { sc: HTMLElement; start: number; rows: { id: string; index: number; top: number }[]; was: string[] } | null = null
	const lineId = (l: Line) => (l.adds ? l.key : (l.option?.id ?? l.key))
	$effect.pre(() => {
		const now = { lines, on: win.on }
		const was = last
		last = now
		held = null
		if (!anchors || !was || was.lines === lines || !(was.on || now.on) || !box) return
		const sc = scrollParent(box)
		if (!sc?.scrollTop) return
		const from = sc.getBoundingClientRect().top + sc.clientTop
		const ids = was.lines.map(lineId)
		const places = new Map(ids.map((id, i) => [id, i]))
		const rows: { id: string; index: number; top: number }[] = []
		for (const el of box.querySelectorAll<HTMLElement>('[data-option-row]')) {
			const { top, bottom } = el.getBoundingClientRect()
			const index = places.get(el.dataset.optionRow!)
			if (bottom > from && top < from + sc.clientHeight && index !== undefined) rows.push({ id: el.dataset.optionRow!, index, top: top - from })
		}
		if (rows.length) held = { sc, start: box.getBoundingClientRect().top - from + sc.scrollTop, rows, was: ids }
	})
	$effect(() => {
		void lines
		if (!held) return
		const { sc, start, rows, was } = held
		held = null
		const kept = RowWindow.stays(rows, was, new Map(lines.map((l, i) => [lineId(l), i])))
		if (kept && win.on) {
			// (Measured as a popover grew into place, it may have been a little off.)
			win.origin = start
			win.toKey(lineOf(kept.id)!, -kept.top)
		} else if (kept) sc.scrollTop += box!.querySelector(`[data-option-row="${CSS.escape(kept.id)}"]`)!.getBoundingClientRect().top - sc.getBoundingClientRect().top - sc.clientTop - kept.top
		dropAnchor()
	})
	// A jump past every line drawn: the browser picks the line it holds still as the list changes above
	// it (scroll anchoring) while the new ones have no place yet, so it holds the wrong one or none.
	// Once they're laid out its pick is dropped, and the next change holds the line at the top, as in a
	// whole list. A frame later, as WebKit holds none from then on if the layout is asked for here.
	let drawnAt = 0
	$effect(() => {
		void parts
		const top = untrack(() => win.scrollTop)
		const jumped = win.on && Math.abs(top - drawnAt) > win.overscan
		drawnAt = top
		if (jumped) requestAnimationFrame(() => requestAnimationFrame(dropAnchor))
	})
	function dropAnchor() {
		if (!box) return
		box.style.overflowAnchor = 'none'
		void getComputedStyle(box).overflowAnchor
		box.style.overflowAnchor = ''
	}
	/** Measures a line once it's drawn. Not while it's being named: its field is taller, and the lines not drawn would be guessed as tall as it. */
	const measured = (id: string, l: Line) => win.on && renaming !== id && win.measure(l.key, after(l))
	function grab(e: PointerEvent, o: Choice) {
		if (e.button !== 0 || !manual) return
		e.preventDefault()
		let ghost: ReturnType<typeof liftGhost> | null = null
		let target: { before: string | null; group: string | undefined } | null = null
		const slots = () => [...(box?.querySelectorAll<HTMLElement>('[data-option-row], [data-group-row]') ?? [])]
		dragFrom(e, {
			slop: 2,
			start: () => {
				drag = { id: o.id, y: -1 }
				dragged = o.id
				const el = box?.querySelector<HTMLElement>(`[data-option-row="${CSS.escape(o.id)}"]`)
				if (el) ghost = liftGhost([el], e, { axis: 'y' })
			},
			move: (ev) => {
				ghost?.move(ev)
				const els = slots()
				const at = dropIndex(els, ev.clientY, 'y')
				const el = els[at]
				// Before a row: its place and group. Before a heading, or at the end: last in the section above.
				const above = (i: number) => {
					for (let k = i - 1; k >= 0; k--) {
						if (els[k].dataset.groupRow) return els[k].dataset.groupRow
						if (els[k].dataset.optionRow) return els[k].dataset.inGroup || undefined
					}
					return undefined
				}
				target = el?.dataset.optionRow ? { before: el.dataset.optionRow, group: el.dataset.inGroup || undefined } : { before: null, group: above(at) }
				const ref = (el ?? els.at(-1))?.getBoundingClientRect()
				const b = box?.getBoundingClientRect()
				if (ref && b) drag = { id: o.id, y: (el ? ref.top : ref.bottom) - b.top }
			},
			end: (_, __, cancelled) => {
				drag = null
				dragged = null
				const t = target
				if (!t || cancelled || t.before === o.id) return ghost?.drop('start')
				ghost?.drop(() => box?.querySelector(`[data-option-row="${CSS.escape(o.id)}"]`))
				const { group: _g, ...rest } = o
				const moved: Choice = { ...rest, ...(t.group ? { group: t.group } : {}) }
				const list = sections.flatMap((x) => x.lines.map((l) => l.option!)).filter((x) => x.id !== o.id)
				const i = t.before ? list.findIndex((x) => x.id === t.before) : -1
				if (i >= 0) list.splice(i, 0, moved)
				else {
					// Last in its section: after the last option of that group (or of no group).
					const last = list.findLastIndex((x) => groupOf(x) === t.group)
					list.splice(last + 1, 0, moved)
				}
				save(list)
			},
		})
	}
</script>

{#snippet colors(hue: Hue | undefined, set: (h: Hue) => void, testid: string)}
	<DropdownMenu.Sub>
		<DropdownMenu.SubTrigger data-testid="{testid}-color"><span class="dvco-dot" style:background="var(--parasol-hue-{choiceHue(hue)})"></span>Color</DropdownMenu.SubTrigger>
		<DropdownMenu.SubContent class="max-h-80 min-w-36 overflow-y-auto">
			<DropdownMenu.RadioGroup value={hue ?? 'gray'} onValueChange={(v) => set(v as Hue)}>
				{#each HUES as h (h)}
					<DropdownMenu.RadioItem value={h} data-testid="{testid}-color-{h}"><span class="dvco-dot" style:background="var(--parasol-hue-{h})"></span>{colorName(h)}</DropdownMenu.RadioItem>
				{/each}
			</DropdownMenu.RadioGroup>
		</DropdownMenu.SubContent>
	</DropdownMenu.Sub>
{/snippet}

{#snippet renameField(label: string, what: string)}
	<Input bind:value={draft} class="{panelField} min-w-0 flex-1" aria-label="Name of {what}" {@attach focus} onblur={commitRename} onkeydown={(e) => {
		if (e.key === 'Enter') (e.preventDefault(), commitRename())
		else if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), (renaming = null))
	}} data-testid="option-rename" placeholder={label} />
{/snippet}

{#snippet addRow(group: ChoiceGroup | undefined)}
	{@const key = group?.id ?? ''}
	{#if adding === key}
		<div class="dvco-row dvco-add">
			<span class="dvco-gutter"><ParasolIcon name="lucide:plus" class="size-3.5" /></span>
			<Input
				bind:value={newOption}
				class="{panelField} dvco-field min-w-0 flex-1"
				placeholder="Option name"
				aria-label={group ? `Add an option to ${group.label}` : 'Add an option'}
				{@attach focus}
				onkeydown={(e) => {
					if (e.key === 'Enter') (e.preventDefault(), add(newOption, group?.id), (newOption = ''))
					else if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), (adding = null))
				}}
				onblur={() => (add(newOption, group?.id), (adding = null))}
				data-testid={group ? 'group-option-new' : 'prop-option-new'}
			/>
		</div>
	{:else if !group}
		<button type="button" class="dvco-ghost parasol-focus-inset" onclick={() => startAdding('')} data-testid="option-add"><span class="dvco-gutter"><ParasolIcon name="lucide:plus" class="size-3.5" /></span>Add an option</button>
	{/if}
{/snippet}

{#snippet optionRow(o: Choice, line: Line)}
	{@const grouped = line.in}
	<div class="dvco-row" class:moving={drag?.id === o.id} data-option-row={o.id} data-in-group={grouped ?? ''} data-testid="option-row" {@attach measured(o.id, line)}>
		{#if manual}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<span class="dvco-grip" onpointerdown={(e) => grab(e, o)} data-testid="option-grip-{o.id}" {@attach shellTooltip({ text: 'Drag to move' })}><ParasolIcon name="lucide:grip-vertical" class="size-3.5" /></span>
		{:else}
			<span class="dvco-gutter"></span>
		{/if}
		{#if renaming === o.id}
			{@render renameField(o.label, o.label)}
		{:else}
			<button type="button" class="dvco-pill parasol-focus-inset" ondblclick={() => startRename(o.id, o.label)} aria-label="{o.label}, double-click to rename" data-testid="option-pill-{o.id}"><Tag label={o.label} hue={(o.hue ?? 'gray') as Hue} size="sm" /></button>
			{#if f.defaultOption === o.id}<span class="dvco-badge" data-testid="option-default-badge">Default</span>{/if}
			<span class="dvco-fill"></span>
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} variant="ghost" size="icon-xs" class="{quietIcon} dvco-more" aria-label="{o.label} options" data-testid="option-menu-{o.id}" {@attach shellTooltip({ text: 'Options' })}><ParasolIcon name="lucide:ellipsis" /></Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="min-w-44">
					<DropdownMenu.Item onSelect={() => setTimeout(() => startRename(o.id, o.label))} data-testid="option-rename-item"><ParasolIcon name="lucide:pencil" />Rename</DropdownMenu.Item>
					{#if f.defaultOption === o.id}
						<DropdownMenu.Item onSelect={() => s.updateField?.(f.id, { defaultOption: undefined })} data-testid="option-default-off"><ParasolIcon name="lucide:circle-off" />Remove as default</DropdownMenu.Item>
					{:else}
						<DropdownMenu.Item onSelect={() => s.updateField?.(f.id, { defaultOption: o.id })} data-testid="option-default"><ParasolIcon name="lucide:star" />Make default</DropdownMenu.Item>
					{/if}
					{@render colors(o.hue, (h) => change(o, { hue: h }), 'option')}
					{#if groups.length}
						<DropdownMenu.Sub>
							<DropdownMenu.SubTrigger data-testid="option-group"><ParasolIcon name="lucide:folder-input" />Move to group</DropdownMenu.SubTrigger>
							<DropdownMenu.SubContent class="min-w-40">
								<DropdownMenu.RadioGroup value={grouped ?? ''} onValueChange={(v) => moveToGroup(o, v || undefined)}>
									<DropdownMenu.RadioItem value="">No group</DropdownMenu.RadioItem>
									{#each groups as g (g.id)}<DropdownMenu.RadioItem value={g.id} data-testid="option-group-{g.id}">{g.label}</DropdownMenu.RadioItem>{/each}
								</DropdownMenu.RadioGroup>
							</DropdownMenu.SubContent>
						</DropdownMenu.Sub>
					{/if}
					<DropdownMenu.Separator />
					<DropdownMenu.Item variant="destructive" onSelect={() => remove(o)} data-testid="option-delete"><ParasolIcon name="lucide:trash-2" />Delete</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{/if}
	</div>
{/snippet}

{#snippet groupRow(g: ChoiceGroup, line: Line)}
	{@const gi = groups.indexOf(g)}
	<div class="dvco-group" data-group-row={g.id} data-testid="group-row" {@attach measured(g.id, line)}>
		<span class="dvco-gutter"><span class="dvco-dot" style:background="var(--parasol-hue-{choiceHue(g.hue)})"></span></span>
		{#if renaming === g.id}
			{@render renameField(g.label, `group ${g.label}`)}
		{:else}
			<span class="dvco-group-name" data-testid="group-name">{g.label}</span>
			{#if g.counts && f.type === 'choice'}
				<!-- What the group counts as, as the box a list row would show (a tooltip says it in words). -->
				<span class="dvco-counts" data-testid="group-counts-{g.id}" {@attach shellTooltip({ text: `Counts as ${countsLabel(g.counts)}` })}><CheckMark checked={g.counts === 'checked' ? true : g.counts === 'between' ? 'mixed' : false} label="Counts as {countsLabel(g.counts)}" /></span>
			{/if}
			<span class="dvco-fill"></span>
			<Button variant="ghost" size="icon-xs" class="{quietIcon} dvco-more" aria-label="Add an option to {g.label}" onclick={() => startAdding(g.id)} data-testid="group-option-add" {@attach shellTooltip({ text: 'Add an option' })}><ParasolIcon name="lucide:plus" /></Button>
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} variant="ghost" size="icon-xs" class="{quietIcon} dvco-more" aria-label="{g.label} options" data-testid="group-menu-{g.id}" {@attach shellTooltip({ text: 'Options' })}><ParasolIcon name="lucide:ellipsis" /></Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="min-w-44">
					<DropdownMenu.Item onSelect={() => setTimeout(() => startRename(g.id, g.label))}><ParasolIcon name="lucide:pencil" />Rename</DropdownMenu.Item>
					{@render colors(g.hue, (h) => setGroups(groups.map((x) => (x.id === g.id ? { ...x, hue: h } : x))), 'group')}
					{#if f.type === 'choice'}
						<DropdownMenu.Sub>
							<DropdownMenu.SubTrigger data-testid="group-counts" value={g.counts ? countsLabel(g.counts) : 'None'}><ParasolIcon name="lucide:square-check" />Counts as</DropdownMenu.SubTrigger>
							<DropdownMenu.SubContent class="min-w-36">
								<DropdownMenu.RadioGroup value={g.counts ?? ''} onValueChange={(v) => setCounts(g, v)}>
									{#each COUNTS as c (c.value)}<DropdownMenu.RadioItem value={c.value} data-testid="group-counts-{c.value || 'none'}">{c.label}</DropdownMenu.RadioItem>{/each}
								</DropdownMenu.RadioGroup>
								<p class="dvco-note">A list can show this property as a checkbox once one group counts as Unchecked and one as Checked.</p>
							</DropdownMenu.SubContent>
						</DropdownMenu.Sub>
					{/if}
					<DropdownMenu.Item disabled={gi === 0} onSelect={() => moveGroup(g, -1)}><ParasolIcon name="lucide:arrow-up" />Move up</DropdownMenu.Item>
					<DropdownMenu.Item disabled={gi === groups.length - 1} onSelect={() => moveGroup(g, 1)}><ParasolIcon name="lucide:arrow-down" />Move down</DropdownMenu.Item>
					<DropdownMenu.Separator />
					<DropdownMenu.Item variant="destructive" onSelect={() => removeGroup(g)} data-testid="group-remove"><ParasolIcon name="lucide:trash-2" />Delete group</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{/if}
	</div>
{/snippet}

<div class="dvco" bind:this={box} {onfocusin} data-testid="prop-options" {@attach win.on && windowed}>
	{#each parts as p (p.key)}
		{#if 'gap' in p}
			<div class="dvco-gap" style:height="{Math.max(0, p.gap - GAP)}px" aria-hidden="true"></div>
		{:else if p.item.option}
			{@render optionRow(p.item.option, p.item)}
		{:else if p.item.adds}
			{@render addRow(p.item.group)}
		{:else}
			{@render groupRow(p.item.group!, p.item)}
		{/if}
	{/each}
	{#if drag && drag.y >= 0}<div class="dvco-drop" style:top="{drag.y}px"></div>{/if}
	{@render addRow(undefined)}
	<button type="button" class="dvco-ghost parasol-focus-inset" onclick={addGroup} data-testid="group-add"><span class="dvco-gutter"><ParasolIcon name="lucide:folder-plus" class="size-3.5" /></span>Add a group</button>
</div>

<style>
	.dvco {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-0-5);
		min-width: 0;
	}
	/* The lines keep the scroll position as the list changes above them, never the space for the undrawn ones. */
	.dvco-gap {
		overflow-anchor: none;
	}
	.dvco-row,
	.dvco-group {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		min-width: 0;
		min-height: var(--parasol-space-7);
	}
	.dvco-group {
		margin-top: var(--parasol-space-2);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
	}
	.dvco-counts {
		display: inline-flex;
		flex: none;
		margin-inline-start: var(--parasol-space-1-5);
	}
	.dvco-note {
		padding: var(--parasol-space-1) var(--parasol-space-2);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
	.dvco-group-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.dvco-fill {
		flex: 1;
	}
	/* The grip sits in the content's left gutter, so the pills line up with the labels above. */
	.dvco-grip {
		height: var(--parasol-space-6);
		cursor: grab;
		touch-action: none;
		opacity: 0.5;
	}
	.dvco-row:hover .dvco-grip,
	.dvco-row:focus-within .dvco-grip {
		opacity: 1;
	}
	.dvco-pill {
		display: flex;
		min-width: 0;
		border-radius: var(--parasol-radius-full);
	}
	.dvco-badge {
		flex: none;
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
	}
	/* The ⋯ and + show on hover or focus, so a list of options reads as a list. */
	.dvco :global(.dvco-more) {
		flex: none;
		opacity: 0;
	}
	.dvco-row:hover :global(.dvco-more),
	.dvco-row:focus-within :global(.dvco-more),
	.dvco-group:hover :global(.dvco-more),
	.dvco-group:focus-within :global(.dvco-more),
	.dvco :global(.dvco-more:focus-visible),
	.dvco :global(.dvco-more[data-state='open']) {
		opacity: 1;
	}
	@media (hover: none) {
		.dvco :global(.dvco-more) {
			opacity: 1;
		}
	}
	.dvco-row.moving {
		opacity: 0.4;
	}
	.dvco-dot {
		flex: none;
		width: var(--parasol-space-2-5);
		height: var(--parasol-space-2-5);
		border-radius: var(--parasol-radius-full);
	}
	/* The grip's column: a + or a folder sits there too, so every row's text starts at one edge. */
	.dvco-gutter,
	.dvco-grip {
		display: grid;
		flex: none;
		place-items: center start;
		/* Icon plus the gap a menu row puts after it, less this row's own gap: an option's pill
		   starts where Duplicate property's text does. */
		width: calc(var(--parasol-menu-icon, var(--parasol-space-3-5)) + var(--parasol-menu-item-gap, var(--parasol-space-2)) - var(--parasol-space-1));
		color: var(--muted-foreground);
	}
	/* Add an option and Add a group read as placeholder text under the list, not as fields or
	   buttons: muted text whose start lines up with an option's name inside its pill. */
	.dvco-ghost {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		min-height: var(--parasol-space-7);
		padding: 0;
		border: 0;
		border-radius: var(--parasol-radius-4);
		background: transparent;
		color: var(--muted-foreground);
		font: inherit;
		font-size: var(--parasol-type-label);
		text-align: start;
		cursor: pointer;
	}
	@media (hover: hover) {
		.dvco-ghost:hover {
			color: var(--foreground);
		}
	}
	@media (hover: hover) {
		.dvco-ghost:hover .dvco-gutter {
			color: inherit;
		}
	}
	.dvco-drop {
		position: absolute;
		inset-inline: 0;
		height: var(--parasol-space-0-5);
		margin-top: -1px;
		background: var(--primary);
		pointer-events: none;
	}
</style>
