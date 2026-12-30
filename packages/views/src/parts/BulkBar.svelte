<!--
  The bar that floats over the view's toolbar while rows are selected: how many, a button for each
  shown property that can be set (as many as fit), then Delete and ⋯ (the rows' own menu, Edit
  property first). A property's button opens its editor (BulkEditor, which the layout draws) and
  what's picked goes into every selected row. "Select all N" takes in every row the view shows,
  as Gmail and Notion offer once some are picked. The toolbar draws it for a table (beside itself,
  placed over it), so every host that places a toolbar has it. Every other layout (list, gallery,
  board, calendar, graph) shows no bar unless the app asks: the selected items' right-click menu
  (RowActions) has the same actions, Edit property for the property buttons and Select all N.

  `foot` is the bar an app asks for (ViewHost's `selectionBar="foot"`): the kit's BulkActionBar at the
  view's foot, in every layout, taking its room from the rows instead of floating over them.
-->
<script lang="ts">
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Button } from '@parasolui/ui/button'
	import { BulkActionBar, shellTooltip } from '@parasolui/ui/desktop'
	import { fitBar } from '@parasolui/ui/toolbar'
	import type { ViewModel } from '../view-model.svelte'
	import RowActions from './RowActions.svelte'
	import { quiet, quietIcon } from './button-looks'
	import { pickedInOrder } from './items'

	let { vm, toolbar, foot = false }: { vm: ViewModel; toolbar?: HTMLElement; foot?: boolean } = $props()

	const rows = $derived(pickedInOrder(vm))
	/** The bar's own buttons: the shown properties, leaving out the name (one name for many rows is rarely meant; Edit property has it). */
	const buttons = $derived.by(() => {
		const ok = new Set(vm.settableFields.map((f) => f.id))
		return vm.fields.filter((f) => ok.has(f.id) && !f.primary)
	})
	/** The layout's word for a row: a row in a table, an item in a list or gallery. */
	const noun = $derived(vm.noun)
	const where = $derived(rows.length === 1 ? `this ${noun}` : `all ${rows.length} ${vm.words.items}`)
	/** Every row the view shows, when only some are selected (over a query source, every row it matches). */
	const all = $derived(vm.rowCount)
	/** How many are selected: over a query source after Select all, every matching row less those ticked off. */
	const count = $derived(vm.sel.all ? vm.sel.count : rows.length)
	/** Select all over a query source picks rows not loaded here; the bar's changes act on rows by id,
	 *  so they wait for the source to take a change to every row its query matches. */
	const partial = $derived(vm.sel.all && count > rows.length)
	const partialReason = $derived(partial ? `Can't change all ${count.toLocaleString()} ${vm.words.items} at once here. Pick the ${vm.words.items} to change.` : undefined)

	// Rule 58: the bar drops property buttons from the end until it fits, never wraps; Edit property still has them all.
	let step = $state(0)
	const shown = $derived(buttons.slice(0, Math.max(0, buttons.length - step)))

	/**
	 * Places the bar: fixed (the toolbar clips what overflows it), over the toolbar, centred in its
	 * height (as Notion's takes the place of the view's tools), from after the view tabs and their
	 * layout switch (`data-bulk-after`; a sidebar button or an app's lead may come before them) to
	 * its end, so the layout can still change while rows are selected. Under the toolbar it covered
	 * the column headers; the toolbar hides its own tools meanwhile (Toolbar.svelte,
	 * data-bulk) and keeps room for the bar's least width (`--dv-bulk-least`), folding its tabs
	 * rather than letting the bar run past its end.
	 *
	 * It follows the toolbar every frame while it shows: a sidebar sliding shut or a window moving
	 * moves the toolbar without resizing anything, and the bar was left behind over the tabs.
	 */
	function place(room: HTMLElement) {
		const bar = toolbar
		if (!bar) return
		const set = () => {
			const r = bar.getBoundingClientRect()
			// With no tabs the toolbar starts with what's at its end, and the bar covers that: it starts where the toolbar does.
			const first = bar.firstElementChild
			const sw = bar.querySelector(':scope > [data-bulk-after]') ?? (first?.matches('.dv-end') ? null : first)
			const from = sw ? sw.getBoundingClientRect().right + 8 : r.left + 8
			// A transformed ancestor (a desktop window) is what fixed is relative to: take its offset off.
			const at = room.getBoundingClientRect()
			const ox = at.left - (parseFloat(room.style.left) || 0)
			const oy = at.top - (parseFloat(room.style.top) || 0)
			const top = r.top + (r.height - room.offsetHeight) / 2
			const want = { left: `${from - ox}px`, top: `${top - oy}px`, width: `${Math.max(0, r.right - 8 - from)}px` }
			for (const [k, v] of Object.entries(want)) if (room.style.getPropertyValue(k) !== v) room.style.setProperty(k, v)
			const pill = room.firstElementChild as HTMLElement | null
			// Its smallest width is worked out again only once it, or something in it, is another size.
			const wide = pill?.getBoundingClientRect().width ?? 0
			if (wide === wideWas && !resized) return
			;[wideWas, resized] = [wide, false]
			const need = pill ? `${least(pill)}px` : ''
			if (bar.style.getPropertyValue('--dv-bulk-least') !== need) bar.style.setProperty('--dv-bulk-least', need)
			for (const el of pill?.children ?? []) if (!seen.has(el)) (seen.add(el), sizes.observe(el, { box: 'border-box' }))
		}
		let wideWas = -1
		let resized = true
		const seen = new WeakSet<Element>()
		const sizes = new ResizeObserver(() => (resized = true))
		let frame = 0
		const follow = () => {
			set()
			frame = requestAnimationFrame(follow)
		}
		// First once the bar is laid out, still before it's painted: measured as it's put in, it had the whole page styled and laid out there and then.
		const laid = new ResizeObserver(() => {
			laid.disconnect()
			follow()
		})
		laid.observe(room)
		return () => {
			laid.disconnect()
			cancelAnimationFrame(frame)
			sizes.disconnect()
			bar.style.removeProperty('--dv-bulk-least')
		}
	}

	/** The pill's width with none of its property buttons (its smallest form): what the toolbar keeps room for. */
	function least(pill: HTMLElement): number {
		const px = (v: string) => parseFloat(v) || 0
		const cs = getComputedStyle(pill)
		const kids = [...pill.children].filter((k): k is HTMLElement => k instanceof HTMLElement && !k.hasAttribute('data-bulk-field'))
		let w = px(cs.paddingLeft) + px(cs.paddingRight) + px(cs.borderLeftWidth) + px(cs.borderRightWidth) + px(cs.columnGap) * Math.max(0, kids.length - 1)
		for (const k of kids) {
			const ks = getComputedStyle(k)
			w += k.getBoundingClientRect().width + px(ks.marginLeft) + px(ks.marginRight)
		}
		return Math.ceil(w)
	}
</script>

<!-- Delete, then ⋯ with the rows' own menu: the same in both places. -->
{#snippet rowActions()}
	{#if vm.canRemove}
		<Button variant="ghost" size="icon-sm" class={foot ? undefined : quietIcon} aria-label={vm.deleteWords?.label ?? `Delete ${rows.length === 1 ? noun : `${rows.length} ${vm.words.items}`}`} disabledReason={partialReason} onclick={() => vm.removeRows(rows)} data-testid="bulk-delete" {@attach shellTooltip({ text: vm.deleteWords?.label ?? (rows.length === 1 ? `Delete ${noun}` : `Delete ${rows.length} ${vm.words.items}`), keys: '⌫' })}><ParasolIcon name="lucide:trash-2" class="size-4" /></Button>
	{/if}
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<Button {...props} variant="ghost" size="icon-sm" class={foot ? undefined : quietIcon} aria-label="More actions" data-testid="bulk-more" {@attach shellTooltip({ text: 'More actions', keys: '⌘/' })}><ParasolIcon name="lucide:ellipsis" class="size-4" /></Button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="start" class="min-w-56" data-testid="bulk-menu">
			{#if rows[0]}<RowActions {vm} row={rows[0]} />{/if}
		</DropdownMenu.Content>
	</DropdownMenu.Root>
{/snippet}

{#if foot}
	<!-- At the view's foot: labels, then icons alone, then fewer property buttons (⋯ › Edit property has them all). -->
	<BulkActionBar {count} {all} label="Selected {vm.words.items}" selectAllTip="Select every {noun} in this view" selectAllKeys={vm.layout === 'table' ? null : undefined} onclear={() => (vm.sel.clear(), vm.refocus())} onselectall={() => (vm.sel.selectAllRows(), vm.refocus())} steps={1 + buttons.length} testid="bulk">
		{#snippet actions(at)}
			{#if vm.selectionActions && !partial}{@render vm.selectionActions(rows)}{/if}
			{#each buttons.slice(0, buttons.length - Math.max(0, at - 1)) as f (f.id)}
				<Button variant="ghost" size={at ? 'icon-sm' : 'sm'} class="gap-1.5 px-2 font-normal" aria-label={at ? `Set ${f.name}` : undefined} aria-haspopup="dialog" aria-expanded={vm.setting?.field === f.id} disabledReason={partialReason} onclick={(e) => vm.setProperty(f.id, rows, (e.currentTarget as HTMLElement).getBoundingClientRect())} data-testid="bulk-field-{f.id}" {@attach shellTooltip({ text: `Set ${f.name} in ${where}` })}>
					<ParasolIcon name={vm.icon(f)} class="size-4" />{#if !at}<span class="dv-bulk-name">{f.name}</span>{/if}
				</Button>
			{/each}
			{@render rowActions()}
		{/snippet}
	</BulkActionBar>
{:else}
<!-- The room spans the toolbar after its layout switch; the pill inside is the bar's natural width, which fitBar measures against it. -->
<div class="dv-bulk-room" data-step={step} {@attach place} {@attach fitBar({ steps: buttons.length, step: () => step, set: (n) => (step = n) })}>
	<div class="dv-bulk" role="toolbar" aria-label="Selected {vm.words.items}" data-testid="bulk-bar">
		<span class="dv-bulk-count" data-testid="bulk-count">{count.toLocaleString()} selected</span>
		<Button variant="ghost" size="icon-sm" class={quietIcon} aria-label="Clear selection" onclick={() => (vm.sel.clear(), vm.refocus())} data-testid="bulk-clear" {@attach shellTooltip({ text: 'Clear selection' })}><ParasolIcon name="lucide:x" class="size-4" /></Button>
		{#if count < all}
			<Button variant="ghost" size="sm" class={quiet} onclick={() => (vm.sel.selectAllRows(), vm.refocus())} data-testid="bulk-all" {@attach shellTooltip({ text: `Select every ${noun} in this view`, keys: vm.layout === 'table' ? undefined : '⌘A' })}>Select all {all.toLocaleString()}</Button>
		{/if}
		{#if shown.length}<span class="dv-bulk-rule" aria-hidden="true" data-bulk-field></span>{/if}
		{#each shown as f (f.id)}
			<Button variant="ghost" size="sm" class="{quiet} text-foreground" aria-haspopup="dialog" aria-expanded={vm.setting?.field === f.id} disabledReason={partialReason} data-bulk-field onclick={(e) => vm.setProperty(f.id, rows, (e.currentTarget as HTMLElement).getBoundingClientRect())} data-testid="bulk-field-{f.id}" {@attach shellTooltip({ text: `Set ${f.name} in ${where}` })}>
				<ParasolIcon name={vm.icon(f)} class="size-4 text-muted-foreground" /><span class="dv-bulk-name">{f.name}</span>
			</Button>
		{/each}
		<span class="dv-bulk-rule" aria-hidden="true"></span>
		{@render rowActions()}
	</div>
</div>
{/if}

<style>
	/*
	 * Floats over the view's toolbar, starting after its layout switch (as Notion's does), and never
	 * wraps (rule 58). The pill has the menus' surface: their
	 * background, edge, corners and drop shadow, so it reads as a floating panel, not part of the bar.
	 */
	.dv-bulk-room {
		position: fixed;
		left: 0;
		top: 0;
		z-index: 30;
		display: flex;
		pointer-events: none;
	}
	.dv-bulk {
		pointer-events: auto;
		flex-shrink: 0;
		display: flex;
		align-items: center;
		gap: var(--parasol-space-0-5);
		padding: var(--parasol-space-1);
		border: var(--parasol-border-width, 1px) solid var(--color-parasol-menu-border);
		border-radius: calc(var(--radius) - 2px);
		background: var(--color-parasol-menu-bg);
		color: var(--foreground);
		/* The theme's shape edge and lift (as menus have), and the floating bars' shadow. */
		box-shadow: var(--parasol-shape-ring-md), var(--parasol-shape-drop-md), var(--parasol-shadow-part-float-bar);
		white-space: nowrap;
	}
	.dv-bulk > :global(*) {
		flex-shrink: 0;
	}
	/* The count is a label like the buttons beside it, in the accent. */
	.dv-bulk-count {
		padding: 0 var(--parasol-space-1) 0 var(--parasol-space-1-5);
		color: var(--primary);
		font-size: var(--parasol-type-label);
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
	.dv-bulk-rule {
		align-self: stretch;
		width: 1px;
		margin: var(--parasol-space-1) var(--parasol-space-0-5);
		background: var(--border);
	}
	.dv-bulk-name {
		max-width: 10rem;
		overflow: hidden;
		text-overflow: ellipsis;
	}
</style>
