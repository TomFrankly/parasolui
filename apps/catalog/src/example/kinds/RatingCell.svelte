<!--
  The Rating kind's cell: five stars, as many filled as the number. With no rating it declines, so
  the value draws as any empty number does.
-->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { FieldCellProps } from '@parasolui/views'

	let { value, builtin }: FieldCellProps = $props()
	const n = $derived(typeof value === 'number' ? Math.max(0, Math.min(5, Math.round(value))) : null)
</script>

{#if n === null}
	{@render builtin()}
{:else}
	<span class="stars" role="img" aria-label="{n} of 5" data-testid="rating-cell">
		{#each [1, 2, 3, 4, 5] as i (i)}<ParasolIcon name="lucide:star" class="size-3.5 {i <= n ? 'on' : 'off'}" />{/each}
	</span>
{/if}

<style>
	.stars {
		display: inline-flex;
		align-items: center;
		gap: var(--parasol-space-0-5);
	}
	/* The icon's own paths are drawn unfilled. */
	.stars :global(.on *) {
		fill: currentColor;
	}
	.stars :global(.off) {
		color: var(--muted-foreground);
		opacity: 0.45;
	}
</style>
