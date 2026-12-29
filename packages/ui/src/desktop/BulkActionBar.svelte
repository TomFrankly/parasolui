<!--
  The bar for what's selected, at the foot of a list's pane: how many, Clear selection, Select all,
  and at its end what can be done to all of them at once. It's part of the pane, under the list, so
  it takes room from the list and never lies over a row. Draw it while two or more rows are
  selected (ListPane's `picked`): one row's actions are in its own menu.

  A list pane is narrow, so the bar steps down to fit (rule 58): first the labels go (Select all,
  and a `BarButton`'s in `actions`, each an icon with a tooltip), then any forms of your own
  (`steps`). `ViewHost` with `selectionBar="foot"` draws this one itself.

    <ListPane items={notes} key={(n) => n.id} multiple bind:this={list} bind:selected bind:picked … />
    {#if picked.length > 1}
      <BulkActionBar count={picked.length} all={notes.length} label="Selected notes" onclear={() => (picked = [])} onselectall={() => list.selectAll()}>
        {#snippet actions()}
          <BarButton icon="lucide:trash-2" label="Delete 3 notes" short="Delete" onclick={remove} />
        {/snippet}
      </BulkActionBar>
    {/if}
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { formatKey } from '../actions'
	import { barEdges } from '../bar-edges'
	import { Button } from '../components/button'
	import { fitBar } from '../fit-bar'
	import { kitHost } from '../host'
	import ParasolIcon from '../icon.svelte'
	import { rovingToolbar } from '../roving-toolbar'
	import { isMacOs } from '../shortcut-keys'
	import { BAR_STEP, provideBarStep } from './barStep'
	import { shellTooltip } from './shellTooltip.svelte'

	let {
		count,
		all,
		label = 'Selected items',
		selectAllTip = 'Select all',
		selectAllKeys = formatKey('Mod+A', isMacOs(kitHost().os?.())),
		onclear,
		onselectall,
		actions,
		steps = 1,
		testid = 'selection',
	}: {
		/** How many are selected. */
		count: number
		/** How many there are to select. Select all shows while `count` is less. */
		all?: number
		/** Names the bar for a screen reader ("Selected notes"). */
		label?: string
		/** Select all's tooltip ("Select every note in this folder"). */
		selectAllTip?: string
		/** Select all's shortcut, in its tooltip. Default: ⌘A; null where the list doesn't have it. */
		selectAllKeys?: string | null
		/** Clear selection was pressed. */
		onclear: () => void
		/** Select all was pressed. Without it there's no such button. */
		onselectall?: () => void
		/** What can be done to the selected rows, at the bar's end; gets the bar's step (0 with labels, 1 icons only, then your own `steps`). */
		actions?: Snippet<[number]>
		/** The bar's last step: 1 (icons only), or more for smaller forms of your own (buttons left out). */
		steps?: number
		/** The test id the bar's parts start with. Default: 'selection' (`selection-bar`, `selection-count`, `selection-clear`, `selection-all`). */
		testid?: string
	} = $props()

	let step = $state(0)
	const icons = $derived(step > 0)
	provideBarStep(() => (icons ? BAR_STEP.icons : BAR_STEP.full))
	const quiet = 'gap-1.5 px-2 font-normal text-muted-foreground hover:text-foreground'
</script>

<div class="parasol-bulk-action-bar" role="toolbar" aria-label={label} data-step={step} data-testid="{testid}-bar" {@attach rovingToolbar()} {@attach barEdges()} {@attach fitBar({ get steps() { return steps }, step: () => step, set: (n) => (step = n) })}>
	<span class="parasol-bulk-action-count" data-testid="{testid}-count">{count.toLocaleString()} selected</span>
	<Button variant="ghost" size="icon-sm" class="text-muted-foreground hover:text-foreground" aria-label="Clear selection" onclick={onclear} data-testid="{testid}-clear" {@attach shellTooltip({ text: 'Clear selection', keys: 'esc' })}><ParasolIcon name="lucide:x" class="size-4" /></Button>
	{#if onselectall && all !== undefined && count < all}
		<Button variant="ghost" size={icons ? 'icon-sm' : 'sm'} class={quiet} aria-label={icons ? `Select all ${all.toLocaleString()}` : undefined} onclick={onselectall} data-testid="{testid}-all" {@attach shellTooltip({ text: selectAllTip, keys: selectAllKeys ?? undefined })}>{#if icons}<ParasolIcon name="lucide:list-checks" class="size-4" />{:else}Select all {all.toLocaleString()}{/if}</Button>
	{/if}
	{#if actions}<div class="parasol-bulk-action-actions">{@render actions(step)}</div>{/if}
</div>

<style>
	/* A pane's bottom bar: the height and hairline of PaneFoot (rule 90), its ends on the bars' gutter. */
	.parasol-bulk-action-bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-0-5);
		flex: none;
		box-sizing: border-box;
		min-width: 0;
		height: max(var(--parasol-pane-foot-h, calc(var(--parasol-control-h-sm) + var(--parasol-inset))), var(--parasol-finger, 0px));
		padding-block: 0;
		padding-inline: calc(var(--parasol-bar-gutter, var(--parasol-gutter)) - var(--parasol-bar-hang-start, 0px)) calc(var(--parasol-bar-gutter-end, var(--parasol-bar-gutter, var(--parasol-gutter))) - var(--parasol-bar-hang-end, 0px));
		box-shadow: inset 0 1px 0 var(--border-subtle);
		white-space: nowrap;
		overflow: hidden;
	}
	.parasol-bulk-action-bar > :global(*) {
		flex-shrink: 0;
	}
	/* The count is a label like the buttons beside it, in the accent. */
	.parasol-bulk-action-count {
		padding-inline-end: var(--parasol-space-1);
		color: var(--primary);
		font-size: var(--parasol-type-label);
		font-weight: 500;
		font-variant-numeric: tabular-nums;
	}
	.parasol-bulk-action-actions {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-0-5);
		margin-inline-start: auto;
	}
</style>
