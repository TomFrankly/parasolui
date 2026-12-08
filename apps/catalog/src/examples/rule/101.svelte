<!--
  Rule 101: one bar, two ways. Don't: the selected tab 32 tall, the chevron 28, the search 36 and
  crowding the bar's edges. Do: the bar sets --parasol-bar-control-h, so every control is 28, and search is a
  collapsible field (the magnifier until it's used).
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { SegmentedControl, SearchField, shellTooltip } from '@parasolui/ui/desktop'
	import Compare from '../../example/Compare.svelte'

	const options = [{ value: 'all', label: 'All', icon: 'lucide:table-2' as const }]
	let q = $state('')
</script>

{#snippet bar(key: 'dont' | 'ok')}
	<div class={['bar', key === 'ok' && 'even']} data-testid="rule101-{key}">
		<SegmentedControl label="Views" value="all" {options} labels="show" collapsed={false} onchange={() => {}} />
		<Button variant="ghost" size="icon-sm" aria-label="All options" {@attach shellTooltip('Layout and view options')}><ParasolIcon name="lucide:chevron-down" class="size-4" /></Button>
		<span class="grow"></span>
		<Button variant="ghost" size="icon-sm" aria-label="Filter" {@attach shellTooltip('Filter')}><ParasolIcon name="lucide:filter" class="size-4" /></Button>
		{#if key === 'ok'}
			<SearchField collapsible bind:value={q} placeholder="Find rows" label="Search this bar" testid="rule101-search" />
		{:else}
			<div class="search"><SearchField value="" placeholder="Find rows" label="Search the crowded bar" /></div>
		{/if}
	</div>
{/snippet}

<Compare dontNote="The tab is 32, the chevron 28 and the search 36: the fills don't line up, and the search crowds the bar's edges." okNote="The bar sets one height, 28, so every fill is the same box. Search is the magnifier until it’s clicked, then eases open to a bare field.">
	{#snippet dont()}{@render bar('dont')}{/snippet}
	{#snippet ok()}{@render bar('ok')}{/snippet}
</Compare>

<style>
	.bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		width: 100%;
		height: var(--parasol-space-12);
		padding: 0 var(--parasol-space-2);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
	}
	.even {
		--parasol-bar-control-h: var(--parasol-space-7);
	}
	.grow {
		flex: 1;
	}
	.search {
		width: calc(var(--parasol-space-12) * 2.5);
	}
</style>
