<!--
  A row's page whose code is still on its way (host-later.ts `rowPages`): the page's surface and
  its top bar at once, at the size the page will have, so nothing moves when it arrives. Its title
  and properties show as skeleton bars only once the wait has lasted 300ms (the spinner timing),
  so a quick load shows no flash.
-->
<script lang="ts">
	import { Skeleton } from '@parasolui/ui/desktop'
	import { useDelayedBusy } from '@parasolui/ui/delayed-busy'
	import { rowPages } from '../host-later'

	const busy = useDelayedBusy(() => true)
	rowPages.preload()
</script>

<div class="dv-page-wait" aria-busy="true" data-testid="page-wait">
	<div class="dv-page-wait-bar"></div>
	{#if busy.current}
		<div class="dv-page-wait-column" aria-hidden="true">
			<Skeleton width="60%" height="1.75rem" />
			{#each { length: 4 }, i (i)}
				<div class="dv-page-wait-row"><Skeleton width="6rem" /><Skeleton width="{40 + ((i * 17) % 30)}%" /></div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.dv-page-wait {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-width: 0;
		min-height: 0;
		background: var(--parasol-pane-fill, var(--background));
		/* The column's sides are a tenth of the pane's width (cqi), as PageShell's scroll area measures them. */
		container-type: inline-size;
	}
	/* The page's top bar (PageShell .dv-bar): the same height and rule. */
	.dv-page-wait-bar {
		height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
		flex-shrink: 0;
		border-bottom: 1px solid var(--border-subtle);
	}
	/* The page's column (PageShell .dv-inner): the same width, sides and gaps. */
	.dv-page-wait-column {
		--dv-column-pad: clamp(var(--parasol-space-6), 10cqi, calc(var(--parasol-space-12) * 2));
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-5);
		width: 100%;
		max-width: calc(var(--parasol-space-12) * 11 + 2 * var(--dv-column-pad));
		margin: 0 auto;
		padding: var(--parasol-space-8) var(--dv-column-pad);
	}
	.dv-page-wait-row {
		display: grid;
		/* The properties' columns (ItemPage .dv-props). */
		grid-template-columns: minmax(6rem, 38%) minmax(0, 1fr);
		gap: var(--parasol-space-3);
	}
</style>
