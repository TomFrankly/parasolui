<!--
  The board view: one column per group (the view always groups; switching to a board groups by
  the first choice property), its rows as cards stacked down it. Drag a card to another column to
  give it that column's value; a collapsed column turns into a narrow strip, which takes drops too. Pointer and keys are the
  item layouts' shared ones (../parts/items.ts). A view with sub-groups (ViewConfig.subgroup) draws
  them in place of the columns (./Subgroups.svelte).
-->
<script lang="ts">
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Button } from '@parasolui/ui/button'
	import { Tag } from '@parasolui/ui/tag'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { choiceHue } from '../hue'
	import { tick } from 'svelte'
	import type { ViewModel } from '../view-model.svelte'
	import Cards from './Cards.svelte'
	import Subgroups from './Subgroups.svelte'
	import { subgroupRows } from './subgroups'
	import { allRows, rowCount, type RowGroup } from '../core/query'
	import LoadMore from '../parts/LoadMore.svelte'
	import BulkEditor from '../parts/BulkEditor.svelte'
	import { marquee } from '../parts/marquee'
	import { itemCopy, itemKey, lineStep } from '../parts/items'
	import { layoutMotion } from '../parts/reorder.svelte'

	let { vm }: { vm: ViewModel } = $props()

	let root = $state<HTMLDivElement>()
	// Cards and columns slide when the view re-sorts, filters or groups, and cascade in on the first render.
	layoutMotion(() => vm, () => root)
	// Where focus goes back to after a menu or the bulk bar acts (vm.refocus).
	$effect(() => {
		vm.root = root ?? null
		// Its keys, for a key pressed while focus was nowhere (ViewHost hands it here).
		const keys = (e: KeyboardEvent) => itemKey(e, vm)
		vm.keys = keys
		return () => {
			if (vm.root === root) vm.root = null
			if (vm.keys === keys) vm.keys = null
		}
	})
	const width = $derived({ s: 220, m: 272, l: 320 }[vm.view.gallery.size])
	const groups = $derived<RowGroup[]>(vm.result.groups ?? [{ key: '', label: 'All', hue: undefined, rows: vm.result.rows, collapsed: false, total: allRows(vm.result).length, more: vm.result.more }])

	// Sub-groups (ViewConfig.subgroup) take the columns' place: their rows and arrow keys are Subgroups.svelte's.
	const subgroups = $derived(vm.result.subgroups)
	const columns = $derived(subgroups ? [] : groups)

	/**
	 * The board is a grid read column by column: each column a row group (its header a row, then a
	 * row per card, each card the row's one cell, then New), a folded column a row of its own. A
	 * column draws only the cards near its screen, so every row says where it sits (aria-rowindex)
	 * among them all (aria-rowcount): `first` is each column's first row.
	 */
	const rows = $derived.by(() => {
		const first = new Map<string, number>()
		let n = 1
		for (const g of groups) {
			first.set(g.key, n)
			n += g.collapsed ? 1 : 1 + g.rows.length + (g.more ? 1 : 0) + (vm.source.addRow ? 1 : 0)
		}
		return { first, count: n - 1 }
	})
	const rowTotal = $derived(subgroups ? subgroupRows(subgroups, !!vm.source.addRow).count : rows.count)

	/**
	 * Columns well off the screen across draw as an empty column as wide: a part coming in while
	 * the rows load then draws the columns on screen, not a column of cards for every group.
	 */
	let across = $state(0)
	let seen = $state(0)
	let room = $state({ start: 0, gap: 0 })
	$effect(() => {
		const el = root
		if (!el) return
		const style = getComputedStyle(el)
		room = { start: parseFloat(style.paddingInlineStart) || 0, gap: parseFloat(style.columnGap) || 0 }
		const on = () => ((across = el.scrollLeft), (seen = el.clientWidth))
		on()
		el.addEventListener('scroll', on, { passive: true })
		const sized = new ResizeObserver(on)
		sized.observe(el)
		return () => (el.removeEventListener('scroll', on), sized.disconnect())
	})
	/** About where each column starts across the board (a folded one as its strip, about a space-10 wide). */
	const lefts = $derived.by(() => {
		const at = new Map<string, number>()
		let x = room.start
		for (const g of columns) {
			at.set(g.key, x)
			x += (g.collapsed ? 40 : width) + room.gap
		}
		return at
	})
	let farWas = new Set<string>()
	/** The open columns more than a screen's width off it either side; none before the board has a width. */
	const far = $derived.by(() => {
		const out = new Set<string>()
		if (seen)
			for (const g of columns) {
				const x = lefts.get(g.key)!
				if (!g.collapsed && (x + width < across - seen || x > across + 2 * seen)) out.add(g.key)
			}
		// The same set while the same columns are far, so a scroll across wakes no column.
		if (out.size === farWas.size && [...out].every((k) => farWas.has(k))) return farWas
		return (farWas = out)
	})

	/** Each column's way to scroll an undrawn card into view (design rule 86), by group key. */
	const reveals = new Map<string, (id: string) => Promise<void> | false>()
	$effect(() => {
		const claim = (id: string) => {
			for (const r of reveals.values()) {
				const shown = r(id)
				if (shown) return shown
			}
		}
		// A card in a column off the screen across: the board scrolls to the column, which then draws.
		const toColumn = async (id: string) => {
			const g = columns.find((c) => !c.collapsed && far.has(c.key) && c.rows.includes(id))
			if (!g || !root) return
			root.scrollLeft = (lefts.get(g.key) ?? 0) - room.start
			across = root.scrollLeft
			await tick()
			return claim(id)
		}
		// A row just added is in no column until the columns' next update: then its column takes it.
		vm.reveal = (id) => claim(id) ?? tick().then(() => claim(id) ?? toColumn(id))
		return () => (vm.reveal = null)
	})
	// ← → go to the card beside in the next column, skipping folded and empty ones; ↓ ↑ walk
	// down the column and stop at its end.
	$effect(() => {
		if (subgroups) return
		const arrow = (from: string, key: string) => {
			const cols = groups.map((g) => (g.collapsed ? [] : g.rows))
			if (key === 'ArrowRight' || key === 'ArrowLeft') return lineStep(cols, from, key === 'ArrowRight' ? 1 : -1)
			const col = cols.find((c) => c.includes(from))
			return col?.[Math.max(0, Math.min(col.length - 1, col.indexOf(from) + (key === 'ArrowDown' ? 1 : -1)))]
		}
		vm.arrow = arrow
		return () => {
			if (vm.arrow === arrow) vm.arrow = null
		}
	})
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div bind:this={root} class="dv-board parasol-scroll-inset" role="grid" aria-label="Board" aria-multiselectable="true" aria-rowcount={rowTotal} tabindex="0" data-focus-park onkeydown={(e) => itemKey(e, vm) && e.preventDefault()} oncopy={(e) => itemCopy(e, vm)} data-testid="board" {@attach marquee(vm)}>
	{#if subgroups}<Subgroups {vm} {root} {reveals} {groups} {subgroups} {width} />{/if}
	{#each columns as g (g.key)}
		{#if g.collapsed}
			<div class="dv-strip-row" role="row" aria-rowindex={rows.first.get(g.key)} data-flip-key="column:{g.key}">
				<div class="dv-strip-cell" role="gridcell">
					<!-- Collapsed, as in Notion and Linear: the label turned on its side (its option's pill kept), the bare count under it. -->
					<Button variant="ghost" class="dv-strip h-auto flex-col justify-start gap-2 px-1.5 py-2" onclick={() => vm.toggleGroup(g.key)} aria-expanded="false" aria-label="Expand {g.label}, {vm.said(rowCount(g))}" data-drop-group={g.key} data-parasol-row-button data-testid="board-strip" {@attach shellTooltip({ text: `Expand ${g.label}` })}>
						<ParasolIcon name="lucide:chevrons-left-right" class="size-3.5 flex-none opacity-60" />
						<span class="dv-strip-label font-medium">{#if g.hue}<Tag hue={choiceHue(g.hue)} label={g.label} size="sm" />{:else}{g.label}{/if}</span>
						<span class="dv-count dv-strip-count" data-testid="board-strip-count">{rowCount(g).toLocaleString()}</span>
					</Button>
				</div>
			</div>
		{:else if far.has(g.key)}
			<div class="dv-far" style:width="{width}px" aria-hidden="true" data-testid="board-column-far"></div>
		{:else}
			<div class="dv-column" role="rowgroup" aria-label={g.label} style:width="{width}px" data-testid="board-column" data-key={g.key} data-flip-key="column:{g.key}">
				<div class="dv-head-row" role="row" aria-rowindex={rows.first.get(g.key)}>
					<div class="dv-head" role="gridcell">
						{#if g.hue}<Tag hue={choiceHue(g.hue)} label={g.label} size="sm" />{:else}<span class="dv-label font-medium" {@attach shellTooltip({ text: g.label, truncated: true })}>{g.label}</span>{/if}
						<span class="dv-count">{rowCount(g).toLocaleString()}</span>{#if g.measure}<span class="dv-count">{g.measure}</span>{/if}
						<span class="flex-1"></span>
						{#if vm.result.groups}
							<Button variant="ghost" size="icon-sm" class="size-6" aria-label="Collapse {g.label}" onclick={() => vm.toggleGroup(g.key)} {@attach shellTooltip({ text: 'Collapse' })}><ParasolIcon name="lucide:chevrons-right-left" class="size-3.5" /></Button>
						{/if}
						{#if vm.source.addRow}
							<Button variant="ghost" size="icon-sm" class="size-6" aria-label="New in {g.label}" onclick={() => (g.key ? vm.addRowIn(g.key) : vm.addRow())} data-testid="board-add" {@attach shellTooltip({ text: 'New' })}><ParasolIcon name="lucide:plus" class="size-3.5" /></Button>
						{/if}
					</div>
				</div>
				<Cards {vm} group={g} {root} {reveals} first={(rows.first.get(g.key) ?? 1) + 1}>
					{#if g.more}
						<!-- The view's load limit keeps cards back in this column (ViewConfig.loadLimit). -->
						<div class="dv-new-row" role="row" aria-rowindex={(rows.first.get(g.key) ?? 1) + 1 + g.rows.length} data-testid="load-more-row">
							<div class="dv-new-cell" role="gridcell"><LoadMore {vm} group={vm.result.groups ? g.key : undefined} class="justify-start" /></div>
						</div>
					{/if}
					{#if vm.source.addRow}
						<div class="dv-new-row" role="row" aria-rowindex={(rows.first.get(g.key) ?? 1) + 1 + g.rows.length + (g.more ? 1 : 0)}>
							<div class="dv-new-cell" role="gridcell">
								<Button variant="ghost" size="sm" class="justify-start gap-1.5 font-normal text-muted-foreground" onclick={() => (g.key ? vm.addRowIn(g.key) : vm.addRow())} data-parasol-row-button data-testid="board-new"><ParasolIcon name="lucide:plus" class="size-3.5" />New</Button>
							</div>
						</div>
					{/if}
				</Cards>
			</div>
		{/if}
	{/each}
</div>
<!-- Edit property and the bulk bar's buttons open their editor here, wherever the view is placed. -->
<BulkEditor {vm} />

<style>
	/* The board holds the focus for its keys (data-focus-park: no ring); the selected cards show where they are. */
	.dv-board {
		/* Holds the copies of items that leave as they fade (motion/reorder). */
		position: relative;
		display: flex;
		align-items: flex-start;
		gap: var(--parasol-space-3);
		height: 100%;
		overflow: auto;
		overscroll-behavior: none;
		padding: var(--parasol-space-3) var(--parasol-space-4);
	}
	.dv-column {
		display: flex;
		flex-direction: column;
		flex-shrink: 0;
		max-height: 100%;
		border-radius: var(--parasol-radius-part-rem-0-625);
		/* A well: a shade off the page in a light theme (--muted, the hover fill, read too dark behind
		   the cards), a step lighter than the page in a dark one. */
		background: var(--color-parasol-drawer-well);
		/* Its cards lift above it (rule 82): the page's card colour in a light theme, a step lighter
		   than the well in a dark one (views.css --dv-well-card). */
		--card: var(--dv-well-card);
	}
	.dv-far {
		flex-shrink: 0;
	}
	.dv-head {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		min-height: var(--parasol-space-10);
		padding: 0 var(--parasol-space-1) 0 var(--parasol-space-3);
		white-space: nowrap;
	}
	/* A Tag keeps its width elsewhere (flex: none); here the name is what gives way. */
	.dv-head > :global(.parasol-tag) {
		flex-shrink: 1;
	}
	.dv-label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.dv-count {
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
		font-size: var(--parasol-type-label);
	}
	/* A folded column: a row of its own (its one cell the strip), as tall as the board. */
	.dv-strip-row {
		display: flex;
		flex-shrink: 0;
		align-self: stretch;
		max-height: 100%;
	}
	.dv-strip-cell,
	.dv-new-cell {
		display: flex;
		flex-direction: column;
	}
	.dv-board :global(.dv-strip) {
		flex: 1;
		width: var(--parasol-space-10);
		border-radius: var(--parasol-radius-part-rem-0-625);
		background: var(--color-parasol-drawer-well);
	}
	/* The label and the count run down the strip; a long label ends in an ellipsis before the count. */
	.dv-strip-label,
	.dv-strip-count {
		writing-mode: vertical-rl;
		white-space: nowrap;
	}
	.dv-strip-label {
		min-height: 0;
		max-height: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.dv-strip-count {
		flex: none;
	}
</style>
