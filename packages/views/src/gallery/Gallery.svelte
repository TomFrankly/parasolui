<!--
  The gallery view: the same rows, groups and selection as the table, as cards. Pointer and keys
  are the item layouts' shared ones (../parts/items.ts): press to select, drag to move (into
  another group too), arrows walk, Delete clears typed values. With Masonry on (Layout settings),
  each group's cards are dealt across columns (MasonryColumn) and keep their own heights.
-->
<script lang="ts">
	import { paneEasing } from '@parasolui/ui/motion'
	import NoMatches from '../parts/NoMatches.svelte'
	import type { ViewModel } from '../view-model.svelte'
	import { GroupHeader, type Hue } from '@parasolui/ui/group-header'
	import { itemCopy, itemKey, pressItem } from '../parts/items'
	import { gridStep } from '../parts/line-step'
	import Card from './Card.svelte'
	import LoadMore from '../parts/LoadMore.svelte'
	import { placeOf, rowCount } from '../core/query'
	import { placeInGroup } from '../core/group-places'
	import { keepNote, keepPlace } from '../parts/view-place.svelte'
	import { GroupedOrder, rowsOf } from '../parts/grouped-order'
	import MasonryColumn from './MasonryColumn.svelte'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import BulkEditor from '../parts/BulkEditor.svelte'
	import { marquee } from '../parts/marquee'
	import { edgeFadeOptions, listFade, RowWindow, searchScrollsToTop } from '@parasolui/ui/list'
	import ScrollPopout from '../parts/ScrollPopout.svelte'
	import { keepInPlace } from '../parts/anchor'
	import { masonryOrder } from '../parts/item-drag'
	import { layoutMotion } from '../parts/reorder.svelte'
	import { holdsTouch } from '@parasolui/ui/drag'
	import { markScrolls } from '@parasolui/ui/desktop'
	import { tick, untrack } from 'svelte'

	let { vm }: { vm: ViewModel } = $props()

	let root = $state<HTMLDivElement>()
	/** The New rows: one under the cards, or one under each open group's. */
	const newRows = $derived(!vm.source.addRow ? 0 : vm.result.groups ? vm.result.groups.filter((g) => !g.collapsed).length : vm.result.rows.length ? 1 : 0)
	// Cards slide when the view re-sorts, filters or groups, and cascade in on the first render.
	layoutMotion(() => vm, () => root)
	// Where focus goes back to after a menu or the bulk bar acts (vm.refocus).
	$effect(() => {
		// The cleanup clears this model, not the next one the prop already gives.
		const m = vm
		vm.root = root ?? null
		// Its keys, for a key pressed while focus was nowhere (ViewHost hands it here).
		const keys = (e: KeyboardEvent) => quickLook(e) || itemKey(e, vm)
		vm.keys = keys
		return () => {
			if (m.root === root) m.root = null
			if (m.keys === keys) m.keys = null
		}
	})
	const min = $derived({ s: 180, m: 240, l: 320 }[vm.view.gallery.size])

	// The width the cards are laid out at. While a pane beside it eases open or shut, it's the width
	// after the ease, from its start: the cards lay out once, as the pane starts to move. Opening, the
	// pane slides into the room that frees; shutting, it slides off the cards beyond the gallery's edge.
	// Come back to, it starts at the width it had: the cards near its place are the first drawn.
	const widthWas = Number(keepNote(() => vm, 'width', () => String(inner)) ?? 0)
	let inner: number = $state(widthWas)
	let laid = $state(widthWas)
	/** The width laid out at when the ease began, while a pane eases. */
	let from = 0
	let gap = $state(12)
	$effect(() => {
		const w = inner
		const change = paneEasing.change
		if (change === null || !w) return void ((from = 0), (laid = w))
		from ||= untrack(() => laid) || w
		laid = Math.max(1, from - change)
	})
	/** The cards' width while a pane eases, set in the same frame the pane's width is; wider than the gallery, the rest is clipped under the pane. */
	const pinned = $derived(paneEasing.change !== null && laid ? `${laid}px` : null)
	// How many cards fit across, as the grid's auto-fill works it out, so the window (design rule 86)
	// can go by lines of cards.
	const cols = $derived(Math.max(1, Math.floor((laid + gap) / (min + gap))))
	// The same count the grid's auto-fill would find, written out so it holds with `cols`.
	const columns = $derived(`repeat(${cols}, minmax(0, 1fr))`)
	/** A card's width, for its cover to ask for a picture that size (Card's `width`). */
	const cardWidth = $derived(laid ? Math.max(1, (laid - gap * (cols - 1)) / cols) : undefined)
	const masonry = $derived(!!vm.view.gallery.masonry)
	/** Each masonry column's reveal, by column. */
	const reveals = new Map<string, (id: string) => boolean>()
	const fit = (el: HTMLElement) => {
		const read = () => {
			const cs = getComputedStyle(el)
			inner = el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)
			const grid = el.querySelector('.dv-grid')
			if (grid) gap = parseFloat(getComputedStyle(grid).rowGap) || 0
		}
		read()
		const ro = new ResizeObserver(read)
		ro.observe(el)
		return () => ro.disconnect()
	}

	/**
	 * Every group header and line of cards in order; each group draws its own drawn lines (`win.span`).
	 * The gallery is a grid whose rows are these (a header, or a line of cards, each card a cell), so
	 * a screen reader moves line by line as the eye does; each one's place here is its aria-rowindex,
	 * which says where a drawn row sits among them all when the window leaves some out.
	 */
	type Item = { key: string; kind: 'head' | 'line'; ids: string[] }
	const linesIn = (ids: readonly string[]) => (masonry ? 0 : Math.ceil(ids.length / cols))
	/** The groups by place: a heading, then its lines (none in a masonry gallery, whose columns window themselves). */
	const order = $derived(vm.result.groups ? new GroupedOrder(vm.result.groups, undefined, linesIn) : null)
	const count = $derived(order ? order.count : linesIn(vm.result.rows))
	/** The lines drawn lately: one with the same cards is the same object, so it isn't drawn again. */
	let made = new Map<string, Item>()
	function lineAt(group: string, ids: readonly string[], j: number): Item {
		const key = `${group}\u0000${j}`
		const now = ids.slice(j * cols, (j + 1) * cols)
		const was = made.get(key)
		if (was && was.ids.length === now.length && was.ids.every((id, k) => id === now[k])) return was
		if (made.size > 4000) made = new Map()
		const line: Item = { key, kind: 'line', ids: now }
		made.set(key, line)
		return line
	}
	const win = new RowWindow<Item>(
		() => [],
		() => 0,
		{
			threshold: 40,
			// By place, so a card added to a long gallery costs the lines drawn, not every line.
			whole: () => {
				const rows = vm.result.rows
				const groups = order
				return {
					count,
					at(i) {
						if (!groups) return lineAt('', rows, i)
						const { k, j } = groups.at(i)
						const g = groups.groups[k]
						return j < 0 ? { key: `${g.key}\u0000h`, kind: 'head', ids: [] } : lineAt(g.key, g.rows, j)
					},
					indexOf(key) {
						const cut = key.lastIndexOf('\u0000')
						const [a, b] = [key.slice(0, cut), key.slice(cut + 1)]
						const k = groups ? groups.group(a) : a ? -1 : 0
						if (k < 0) return -1
						if (b === 'h') return groups ? groups.head(k) : -1
						return Number(b) < linesIn(groups ? rowsOf(groups.groups[k]) : rows) ? (groups ? groups.head(k) + 1 : 0) + Number(b) : -1
					},
					estimate: vm.view.gallery.cover || vm.view.gallery.preview ? 280 : 140,
					odd: groups?.odd(68, () => 0),
				}
			},
		},
	)
	// The opened card stays under the pointer as a page opening beside the view narrows it (rule 103).
	const hold = {
		id: () => vm.opened,
		find: (id: string) => root?.querySelector(`[data-row-id="${CSS.escape(id)}"]`),
		reveal: (id: string) => vm.reveal?.(id),
		relaid: (changed: (() => void) | null) => (relaid = changed),
	}
	let relaid: (() => void) | null = null
	/** The cards shown, group by group (a folded group shows none). */
	const shownIds = (): [string, string[]][] => (vm.result.groups ? vm.result.groups.map((g) => [g.key, g.collapsed ? [] : g.rows]) : [['', vm.result.rows]])
	/** Where a card is among its group's, -1 when it isn't there. */
	const placeIn = (ids: readonly string[], id: string) => (vm.result.groups ? placeInGroup(ids, id) : placeOf(ids)(id))
	/** The key of the line a card is on, undefined when it isn't in the group. */
	const lineOf = (group: string, ids: readonly string[] | undefined, id: string) => {
		const at = ids ? placeIn(ids, id) : -1
		return at < 0 ? undefined : `${group}\u0000${Math.floor(at / cols)}`
	}
	// A masonry gallery's columns draw its cards (MasonryColumn joins them to this). By what's drawn: as it's left, `masonry` is the next view's.
	const place = keepPlace(() => vm, 'gallery', () => ({
		...((root ? root.querySelector('.dv-masonry') : masonry) ? {} : { win, keys: (id, group) => (id ? [lineOf(group, shownIds().find(([g]) => g === group)?.[1], id), ...shownIds().map(([g, ids]) => lineOf(g, ids, id))] : [`h\u0000${group}`]) }),
		heads: '.dv-head',
	}))
	let wasPinned: string | null = null
	// The cards just took a width the gallery's own doesn't show (or let it go): the opened card stays put through it.
	$effect(() => {
		const now = pinned
		// Once the cards are drawn at it: `laid` is set in an effect too, so the template may not have caught up yet.
		if (now !== wasPinned) void tick().then(() => relaid?.())
		wasPinned = now
	})
	$effect(() => {
		// The cleanup clears this model, not the next one the prop already gives.
		const m = vm
		vm.reveal = (id) => {
			if (masonry) {
				for (const r of reveals.values()) if (r(id)) return
				return
			}
			for (const [group, ids] of shownIds()) {
				const at = placeIn(ids, id)
				if (at >= 0) return win.reveal(`${group}\u0000${Math.floor(at / cols)}`, () => root?.querySelector(`[data-row-id="${CSS.escape(id)}"]`))
			}
		}
		return () => (m.reveal = null)
	})
	// ↓ ↑ go to the card below or above, on the lines the cards are drawn in: each group's
	// cards `cols` to a line, as the grid lays them and as masonry deals them to its columns. ← → walk in order.
	$effect(() => {
		// The cleanup clears this model, not the next one the prop already gives.
		const m = vm
		const arrow = (from: string, key: string) => {
			if (key !== 'ArrowDown' && key !== 'ArrowUp') return undefined
			return gridStep(shownIds().map(([, ids]) => ids), cols, from, key === 'ArrowDown' ? 1 : -1, placeIn)
		}
		vm.arrow = arrow
		return () => {
			if (m.arrow === arrow) m.arrow = null
		}
	})

	/**
	 * Space opens the focused card (or the one selected) in the modal, as Quick Look does, when the
	 * host shows rows there (ViewHost's rowIn="modal"); the modal's own Space closes it again.
	 */
	function quickLook(e: KeyboardEvent): boolean {
		if (e.key !== ' ' || vm.rowIn !== 'modal' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return false
		const t = e.target as HTMLElement
		if (t.closest('input, textarea, select, button, [contenteditable="true"]')) return false
		const one = t.closest<HTMLElement>('[data-row-id]')?.dataset.rowId ?? (vm.sel.rows.length === 1 ? vm.sel.rows[0] : null)
		if (!one) return false
		vm.open(one)
		return true
	}
</script>

{#snippet cards(group: string, ids: string[])}
	{#if masonry}
		<div class="dv-masonry" style:grid-template-columns="repeat({cols}, minmax(0, 1fr))" data-drop-group={group} {@attach masonryOrder(ids, cols)}>
			{#each { length: cols }, i (i)}<MasonryColumn {vm} {group} {ids} at={i} {cols} placeOf={(id) => placeIn(ids, id)} scroller={root} {root} {reveals} width={cardWidth} />{/each}
		</div>
	{:else}{@render lines(group, ids)}{/if}
{/snippet}

{#snippet lines(group: string, ids: string[])}
	{@const a = order ? order.head(order.group(group)) + 1 : 0}
	{@const sp = win.span(a, a + linesIn(ids))}
	<!-- Each line of cards is a grid row (its cards the cells), laid out on the same columns as every other line. -->
	<div class="dv-grid" style:padding-block-start={sp.top ? `${sp.top}px` : null} style:padding-block-end={sp.bottom ? `${sp.bottom}px` : null} data-drop-group={group}>
		{#each Array.from({ length: sp.end - sp.start }, (_, k) => lineAt(group, ids, sp.start - a + k)) as line (line.key)}
			<div class="dv-line" role="row" aria-rowindex={win.keyIndex(line.key) + 1} style:grid-template-columns={columns} {@attach win.on && win.measure(line.key, gap)}>
				{#each line.ids as id (id)}<Card {vm} {id} {group} fields={vm.fields} width={cardWidth} onpick={(e) => pressItem(e, vm, id, root, 'grid')} />{/each}
			</div>
		{/each}
	</div>
{/snippet}

<!-- New, after a gallery's cards or a group's, as the board's columns have it: the card takes the group's value. -->
{#snippet newCard(group: string)}
	{#if vm.source.addRow}
		<div class="dv-gallery-new" role="row">
			<div role="gridcell"><Button variant="ghost" size="sm" class="justify-start gap-1.5 font-normal text-muted-foreground" onclick={() => (group ? vm.addRowIn(group) : vm.addRow())} data-parasol-row-button data-testid="gallery-new-card"><ParasolIcon name="lucide:plus" class="size-3.5" />{vm.words.add}</Button></div>
		</div>
	{/if}
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div bind:this={root} class="dv-gallery parasol-scroll-inset" style:--dv-laid={pinned} data-pinned={pinned ? '' : undefined} role="grid" aria-label="Gallery" aria-multiselectable="true" aria-rowcount={masonry ? -1 : count + (vm.empty || !vm.result.rows.length ? 1 : 0) + newRows} tabindex="0" data-focus-park onkeydown={(e) => (quickLook(e) || itemKey(e, vm)) && e.preventDefault()} oncopy={(e) => itemCopy(e, vm)} data-testid="gallery" {@attach markScrolls()} {@attach marquee(vm)} {@attach holdsTouch} {@attach fit} {@attach win.scroller} {@attach place} {@attach searchScrollsToTop(vm.view.search)} {@attach keepInPlace(hold)} {@attach listFade(edgeFadeOptions(vm.edgeFade))}>
	<div {@attach win.body}></div>
	{#if vm.result.groups}
		{#each vm.result.groups as g (g.key)}
			<!-- A group is a row group: its header a row of its own, then its lines. -->
			<div class="dv-group" role="rowgroup" data-testid="gallery-group">
				<div class="dv-head" role="row" data-flip-key="group:{g.key}" aria-rowindex={masonry ? undefined : win.keyIndex(`${g.key}\u0000h`) + 1} {@attach win.on && win.measure(`${g.key}\u0000h`, 28)}>
					<div class="min-w-0" role="gridcell">
						<GroupHeader label={g.label} hue={g.hue as Hue | undefined} count={rowCount(g)} measure={g.measure} collapsed={g.collapsed} ontoggle={() => vm.toggleGroup(g.key)} data-testid="group-{g.key}" />
					</div>
				</div>
				{#if !g.collapsed}{@render cards(g.key, g.rows)}{#if g.more}<div class="dv-gallery-more" role="row"><div role="gridcell"><LoadMore {vm} group={g.key} /></div></div>{/if}{@render newCard(g.key)}{/if}
			</div>
		{/each}
	{:else}
		{@render cards('', vm.result.rows)}
		<!-- A source that arranges holds a gallery's first cards: Load more asks for more (a gallery over every row shows them all). -->
		{#if vm.result.more}<div class="dv-gallery-more" role="row"><div role="gridcell"><LoadMore {vm} /></div></div>{/if}
		{#if vm.result.rows.length}{@render newCard('')}{/if}
	{/if}
	{#if vm.empty && !vm.result.groups}
		<!-- Nothing yet: a card-shaped Add row where the first card will go (design rule 91). -->
		<div class="dv-grid">
			<div class="dv-line" role="row" aria-rowindex={count + 1} style:grid-template-columns={columns}>
				<div class="dv-mock-cell" role="gridcell">
					<Button variant="ghost" class="dv-mock font-normal text-muted-foreground" onclick={() => vm.addRow()} data-testid="gallery-new"><ParasolIcon name="lucide:plus" class="size-3.5" />Add {vm.words.row}</Button>
				</div>
			</div>
		</div>
	{:else if !vm.result.rows.length}
		<div role="row" aria-rowindex={count + 1}><div class="dv-empty" role="gridcell"><NoMatches {vm} /></div></div>
	{/if}
</div>
<ScrollPopout {win} {vm} rowOf={(it) => it.ids[0]} />
<!-- Edit property and the bulk bar's buttons open their editor here, wherever the view is placed. -->
<BulkEditor {vm} />

<style>
	.dv-gallery-more {
		padding-block: var(--parasol-space-2);
	}
	/* The gallery holds the focus for its keys (data-focus-park): the selected cards show where they are, and the keyboard ring goes on them (views.css). */
	/* No rubber band, only on an axis it scrolls (markScrolls): grown to fit inside a page that
	   scrolls, it must not end the wheel there. */
	.dv-gallery:global([data-scrolls-y]) {
		overscroll-behavior-y: none;
	}
	.dv-gallery:global([data-scrolls-x]) {
		overscroll-behavior-x: none;
	}
	.dv-gallery {
		/* Holds the copies of items that leave as they fade (motion/reorder). */
		position: relative;
		height: 100%;
		overflow: auto;
		padding: var(--parasol-space-4);
	}
	/* The scrollbar's room is kept while it's away (scrollbars.css), so nothing moves sideways when
	   it comes and goes; the end padding gives the gutter back, so with no scrollbar it looks the same. */
	@supports selector(::-webkit-scrollbar) {
		.dv-gallery {
			scrollbar-gutter: stable;
			padding-inline-end: calc(var(--parasol-space-4) - var(--parasol-scrollbar-gutter));
		}
	}
	/* The lines stack with the cards' gap between them; each line lays its cards on the gallery's columns. */
	.dv-grid {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
	}
	.dv-grid,
	.dv-masonry {
		width: var(--dv-laid, auto);
	}
	/* Cards laid out wider than the gallery while a pane shuts: no sideways scrollbar for the moment.
	   The opened card holds the scroll through the reflow (keepInPlace), so the browser's anchor doesn't move it too. */
	.dv-gallery[data-pinned] {
		overflow-x: hidden;
		overflow-anchor: none;
	}
	/* Masonry: the columns side by side, each stacking its cards at their own heights. */
	.dv-masonry {
		display: grid;
		gap: var(--parasol-space-3);
		align-items: start;
	}
	.dv-line {
		display: grid;
		gap: var(--parasol-space-3);
	}
	/* A group's heading stays at the top while its cards scroll under it, until the next group's
	   pushes it off; the gallery's top padding scrolls away above it. */
	.dv-head {
		display: flex;
		position: sticky;
		top: calc(-1 * var(--parasol-space-4));
		z-index: 2;
		/* A little of the background around it, held, without moving it from where it sits. */
		padding-block: var(--parasol-space-1);
		margin-block: calc(-1 * var(--parasol-space-1));
		background: var(--background);
	}
	.dv-group {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		padding-bottom: var(--parasol-space-5);
	}
	/* The group's heading sits at the cards' left edge (a stretched button would centre it over them),
	   its chevron in line with the cards as in the list. */
	.dv-head :global(button) {
		margin-inline-start: calc(-1 * var(--parasol-space-1));
	}
	.dv-empty {
		color: var(--muted-foreground);
	}
	.dv-gallery-new {
		margin-inline-start: calc(-1 * var(--parasol-space-2));
		margin-block-start: calc(-1 * var(--parasol-space-1));
	}
	/* The Add row card: a card's size, corners and hairline, holding the place of the first card. */
	.dv-mock-cell {
		display: flex;
		flex-direction: column;
	}
	.dv-mock-cell > :global(.dv-mock) {
		height: calc(var(--parasol-space-12) * 2);
		border: 1px solid var(--border-subtle);
		border-radius: var(--parasol-radius-8);
		gap: var(--parasol-space-1-5);
	}
</style>
