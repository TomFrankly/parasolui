<!--
  One board column's cards, and the place they drop into. The column scrolls on its own, so it has
  its own window (design rule 86): a few dozen cards all draw, a long column only those near its
  screen. `children` comes after the cards (the New button). Each card is a grid row of its own
  (the card its one cell), numbered among the board's rows from `first`.
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import type { ViewModel } from '../view-model.svelte'
	import Card from '../gallery/Card.svelte'
	import { pressItem } from '../parts/items'
	import { RowWindow, edgeFadeOptions, listFade, searchScrollsToTop } from '@parasolui/ui/list'
	import { markScrolls } from '@parasolui/ui/desktop'
	import { isGrown } from '../core/columns'
	import { placeInGroup } from '../core/group-places'
	import { windowWhileFilling } from '../parts/hold-top.svelte'
	import { subgroupColumn } from './subgroups'
	import { joinPlace, keepPlace } from '../parts/view-place.svelte'

	let {
		vm,
		group,
		subgroup,
		root,
		reveals,
		first = 1,
		children,
	}: {
		vm: ViewModel
		group: { key: string; rows: string[] }
		/** The sub-group these cards are in, on a board with sub-groups: a card dropped here takes its value too. */
		subgroup?: string
		root: HTMLElement | undefined
		/** Where the board finds this column's reveal, for keyboard moves to an undrawn card. */
		reveals: Map<string, (id: string) => Promise<void> | false>
		/** The board row (aria-rowindex) of this column's first card. */
		first?: number
		children?: Snippet
	} = $props()

	let el = $state<HTMLDivElement>()
	/** The gap between cards, which the window counts after each one. */
	let gap = $state(8)
	$effect(() => {
		if (el) gap = parseFloat(getComputedStyle(el).rowGap) || 0
	})

	/**
	 * Over rows coming in parts, or that last came that way (ViewModel.fills), the column's cards
	 * are placed by position, made only for those drawn: a part costs what's on the screen, not a
	 * card and a place for every row of the column.
	 */
	const placed = $derived(vm.filling || isGrown(vm.source.rows))
	/** The column's cards by place, so a card added to a long column costs what's drawn, not every card. */
	const list = $derived({ count: group.rows.length, at: (i: number) => ({ key: group.rows[i] }), indexOf: (key: string) => placeInGroup(group.rows, key), estimate: 120 })
	// While the rows come in parts, a column draws the cards near its screen however few it holds:
	// a part would otherwise draw every card of a short column again.
	const whileFilling = windowWhileFilling(() => vm, () => win)
	const win: RowWindow<{ key: string }> = new RowWindow(
		() => [],
		() => 0,
		{
			threshold: 60,
			windowed: whileFilling.windowed,
			overscanNow: whileFilling.overscan,
			// The card being renamed stays drawn while the column scrolls, so its title keeps the text.
			pins: () => [vm.renaming],
			positional: () => (placed ? list : null),
			whole: () => list,
			// A column that scrolls itself. One with every card drawn has no gap for the browser's own anchoring to hold, and sub-grouped columns share a scroller.
			anchor: () => subgroup === undefined && win.on,
		},
	)

	// svelte-ignore state_referenced_locally (a column is drawn for one group and sub-group)
	const place = subgroup === undefined ? keepPlace(() => vm, `column:${group.key}`, () => ({ win, keys: (id) => [id] })) : null
	// svelte-ignore state_referenced_locally
	if (subgroup !== undefined) joinPlace(() => vm, 'board', win, (id, g) => (g === null || g === subgroupColumn(subgroup, group.key) ? [id] : []), () => el)

	// In a sub-group the column is as tall as its cards and the board scrolls, not the column: the
	// cards drawn are those near the board's screen, from where the column sits in it. Without this a
	// sub-group's column drew only its first cards, wherever the board was scrolled.
	const boardScrolls = $derived(subgroup !== undefined && root ? root : null)
	$effect(() => {
		if (boardScrolls) return win.scroller(boardScrolls)
	})

	$effect(() => {
		const key = group.key
		reveals.set(key, (id) => {
			if (placeInGroup(group.rows, id) < 0) return false
			return win.reveal(id, () => el?.querySelector(`[data-row-id="${CSS.escape(id)}"]`))
		})
		return () => reveals.delete(key)
	})
</script>

<div bind:this={el} class="dv-cards" data-drop-group={group.key} data-drop-subgroup={subgroup} {@attach markScrolls()} {@attach subgroup === undefined && win.scroller} {@attach place} {@attach subgroup === undefined && searchScrollsToTop(vm.view.search)} {@attach listFade(edgeFadeOptions(vm.edgeFade))}>
	<div class="dv-origin" {@attach win.body}></div>
	{#if win.range.top}<div style:height="{win.range.top}px" aria-hidden="true"></div>{/if}
	{#each win.drawn as p (p.key)}
		{#if 'gap' in p}<div style:height="{Math.max(0, p.gap - gap)}px" aria-hidden="true"></div>
		{:else}
			<div role="row" aria-rowindex={first + win.keyIndex(p.key)} {@attach win.on && win.measure(p.key, gap)}>
				<Card {vm} id={p.key} group={group.key} fields={vm.fields} flow onpick={(e) => pressItem(e, vm, p.key, root, 'y')} />
			</div>
		{/if}
	{/each}
	{#if win.range.bottom}<div style:height="{win.range.bottom}px" aria-hidden="true"></div>{/if}
	{@render children?.()}
</div>

<style>
	/* The drop zone fills the column so a card can land below the last one. */
	.dv-cards {
		/* Clips the copies of cards that leave as they fade (motion/reorder). */
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		min-height: calc(2 * var(--parasol-space-8));
		padding: 0 var(--parasol-space-2) var(--parasol-space-2);
		overflow-y: auto;
	}
	/* No rubber band, only while the column scrolls (markScrolls). */
	.dv-cards:global([data-scrolls-y]) {
		overscroll-behavior-y: none;
	}
	/* A column that scrolls keeps its cards centred: the scrollbar's gutter (14px, scrollbars.css)
	   is kept on both sides, scrolling or not, and stands in for most of the side padding. Browsers
	   that draw the kit's scrollbar only; elsewhere it floats over the cards and takes no room.
	   The gutter is outside the box the column clips to, so a ring's width of padding stays: a
	   selected card's ring (and a focus ring) draws whole on both sides, by the scrollbar too.
	   Every column keeps the same gutter, so cards are the same width whether a column scrolls. */
	@supports selector(::-webkit-scrollbar) {
		.dv-cards {
			scrollbar-gutter: stable both-edges;
			padding-inline: var(--parasol-focus-ring-width);
		}
	}
	.dv-cards > :global(*) {
		flex-shrink: 0;
	}
	/* Where the cards start, for the window; it takes no room, so the column's gap isn't doubled. */
	.dv-cards > .dv-origin {
		margin-bottom: calc(-1 * var(--parasol-space-2));
	}
</style>
