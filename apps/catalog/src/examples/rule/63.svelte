<!--
  Rule 63: icons at whatever size and stroke came to hand, and at the two sizes with the one stroke.
  The kit's app.css draws every icon at --parasol-icon-stroke; the don't side puts Lucide's 2 (and a 1px
  outlier) back so the two can be compared.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'
</script>

<Compare dontNote="Four buttons, four icon sizes, and Lucide’s heavier stroke. The copy icon is a thin outlier. Reading list has a filled glyph beside outline icons." okNote="14 in the 24px buttons, 16 in the 28px button and as a row’s leading icon. One stroke, a little lighter. Page and database are outlines.">
	{#snippet dont()}
		<div class="col heavy">
			<div class="bar">
				<Button variant="ghost" size="icon-sm" aria-label="Search"><ParasolIcon name="lucide:search" class="size-3" /></Button>
				<Button variant="ghost" size="icon-sm" aria-label="Copy"><span class="thin"><ParasolIcon name="lucide:copy" class="size-5" /></span></Button>
				<Button variant="ghost" size="icon-sm" aria-label="Filter"><ParasolIcon name="lucide:filter" class="size-6" /></Button>
				<Button variant="ghost" size="icon-sm" aria-label="Delete"><ParasolIcon name="lucide:trash-2" class="size-4.5" /></Button>
			</div>
			<div class="row"><ParasolIcon name="lineicons:notion" class="size-5" />Reading list</div>
			<div class="row"><ParasolIcon name="lucide:database" class="size-3" />Books</div>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="col">
			<div class="bar">
				<Button variant="ghost" size="icon-xs" aria-label="Search"><ParasolIcon name="lucide:search" class="size-3.5" /></Button>
				<Button variant="ghost" size="icon-xs" aria-label="Copy"><ParasolIcon name="lucide:copy" class="size-3.5" /></Button>
				<Button variant="ghost" size="icon-xs" aria-label="Filter"><ParasolIcon name="lucide:filter" class="size-3.5" /></Button>
				<Button variant="ghost" size="icon-sm" aria-label="Delete"><ParasolIcon name="lucide:trash-2" class="size-4" /></Button>
			</div>
			<div class="row"><ParasolIcon name="lucide:file-text" class="size-4" />Reading list</div>
			<div class="row"><ParasolIcon name="lucide:database" class="size-4" />Books</div>
		</div>
	{/snippet}
</Compare>

<style>
	.col {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.thin {
		display: flex;
	}
	.heavy :global(svg [stroke-width]) {
		stroke-width: 2;
	}
	.heavy .thin :global(svg [stroke-width]) {
		stroke-width: 1;
	}
</style>
