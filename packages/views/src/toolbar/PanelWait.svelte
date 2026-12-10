<!--
  A toolbar panel whose code is still on its way (toolbar/panels.ts): fetched the moment it's opened, and an empty box in the popover
  at the panel's least height, with skeleton rows once the wait has lasted 300ms (the spinner
  timing), so a quick load shows no flash.
-->
<script lang="ts">
	import { Skeleton } from '@parasolui/ui/desktop'
	import { useDelayedBusy } from '@parasolui/ui/delayed-busy'
	import { toolbarPanels } from '../host-later'

	/** Skeleton rows shown while it waits. */
	const ROWS = 3
	const busy = useDelayedBusy(() => true)
	// Opened before the idle load got to it: fetched now, and drawn in this one's place as it arrives.
	toolbarPanels.preload()
</script>

<div class="dv-panel-wait" aria-busy="true" data-testid="panel-wait">
	{#if busy.current}{#each { length: ROWS }, i (i)}<Skeleton width="{50 + ((i * 17) % 40)}%" />{/each}{/if}
</div>

<style>
	.dv-panel-wait {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
		min-height: calc(var(--parasol-control-h-md) * 3);
		padding: var(--parasol-space-3);
	}
</style>
