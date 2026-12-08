<!--
  Rule 51: a search row under the bar that names the list. One side insets and rounds the two
  bars differently; the other gives them the same side padding and radius, so the icons line up.
-->
<script lang="ts">
	import { SearchField } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'

	let a = $state('')
	let b = $state('')
</script>

{#snippet top()}
	<ParasolIcon name="lucide:database" class="size-3.5" />
	<span class="label font-medium">Databases</span>
	<span class="n">12</span>
{/snippet}

<Compare dontNote="Look down the left edge: the magnifier sits further in than the database icon, the search row is narrower than the bar above, and one has square corners." okNote="Both bars have the same side padding and the same radius. The database icon and the magnifier start at one x, and the two right edges meet.">
	{#snippet dont()}
		<div class="column">
			<div class="bar square">{@render top()}</div>
			<div class="inset"><SearchField bind:value={a} placeholder="Search databases by name" /></div>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="column">
			<div class="bar">{@render top()}</div>
			<SearchField bind:value={b} placeholder="Search databases by name" />
		</div>
	{/snippet}
</Compare>

<style>
	.column {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1-5);
	}
	/* The same box as the SearchField under it: one control tall, its side padding, its radius. */
	.bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1-5);
		height: var(--parasol-control-h-md);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		background: var(--parasol-tint-hover);
		font-size: var(--parasol-type-body);
		color: var(--subtle-foreground);
	}
	.label {
		flex: 1;
		min-width: 0;
		color: var(--foreground);
	}
	.n {
		font-size: var(--parasol-type-caption);
		font-variant-numeric: tabular-nums;
	}
	/* Broken: the bar is flush and square, and the search row has an inset of its own. */
	.bar.square {
		padding: 0 var(--parasol-space-1);
		border-radius: 0;
	}
	.inset {
		padding-inline: var(--parasol-space-3);
	}
</style>
