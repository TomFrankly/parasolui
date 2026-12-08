<!-- Rule 64: a bar with icon buttons at every size the kit has, and one with the two sizes the rule allows. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { SegmentedControl, shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Switch } from '@parasolui/ui/switch'
	import Compare from '../../example/Compare.svelte'

	let view = $state('list')
	let pinned = $state(true)
	const VIEWS = [
		{ value: 'list', label: 'List' },
		{ value: 'board', label: 'Board' },
	]
</script>

<Compare dontNote="Four icon buttons at 24, 28, 32 and 36. None lines up with the switcher, and Back is a different size on every screen." okNote="The bar: Back and the tools are 28, like the switcher beside them. The dense row: 24. The Switch has one size.">
	{#snippet dont()}
		<div class="col">
			<div class="bar">
				<Button variant="ghost" size="icon-lg" aria-label="Back" {@attach shellTooltip('Back')}><ParasolIcon name="lucide:chevron-left" class="size-4" /></Button>
				<SegmentedControl bind:value={view} label="View (mixed sizes)" options={VIEWS} />
				<span class="end">
					<Button variant="ghost" size="icon-xs" aria-label="Search" {@attach shellTooltip('Search')}><ParasolIcon name="lucide:search" /></Button>
					<Button variant="ghost" size="icon" aria-label="Filter" {@attach shellTooltip('Filter')}><ParasolIcon name="lucide:filter" /></Button>
				</span>
			</div>
			<div class="row">
				<span class="grow">Pinned</span>
				<Button variant="ghost" size="icon" aria-label="Edit" {@attach shellTooltip('Edit')}><ParasolIcon name="lucide:pencil" /></Button>
				<Button variant="ghost" size="icon-sm" aria-label="Delete" {@attach shellTooltip('Delete')}><ParasolIcon name="lucide:trash-2" /></Button>
			</div>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="col">
			<div class="bar">
				<Button variant="ghost" size="icon-sm" aria-label="Back" {@attach shellTooltip('Back')}><ParasolIcon name="lucide:chevron-left" class="size-4" /></Button>
				<SegmentedControl bind:value={view} label="View" options={VIEWS} />
				<span class="end">
					<Button variant="ghost" size="icon-sm" aria-label="Search" {@attach shellTooltip('Search')}><ParasolIcon name="lucide:search" /></Button>
					<Button variant="ghost" size="icon-sm" aria-label="Filter" {@attach shellTooltip('Filter')}><ParasolIcon name="lucide:filter" /></Button>
				</span>
			</div>
			<div class="row">
				<span class="grow">Pinned</span>
				<Switch bind:checked={pinned} aria-label="Pinned" />
				<Button variant="ghost" size="icon-xs" aria-label="Edit" {@attach shellTooltip('Edit')}><ParasolIcon name="lucide:pencil" /></Button>
				<Button variant="ghost" size="icon-xs" aria-label="Delete" {@attach shellTooltip('Delete')}><ParasolIcon name="lucide:trash-2" /></Button>
			</div>
		</div>
	{/snippet}
</Compare>

<style>
	.col {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
	.bar,
	.row {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		min-width: 0;
	}
	.row {
		padding-left: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.end {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		margin-left: auto;
	}
	.grow {
		flex: 1;
		min-width: 0;
	}
</style>
