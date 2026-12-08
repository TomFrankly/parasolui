<!--
  Rule 66: property rows as in a flow editor (the kit has no property row of its own,
  so these are drawn here). One side cuts a long value with an ellipsis; the other shows all of
  it, and can switch from side by side to Stacked.
-->
<script lang="ts">
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import Compare from '../../example/Compare.svelte'

	type Layout = 'row' | 'stacked'
	let layout = $state<Layout>('row')
	const PROPS = [
		{ name: 'Name', value: 'How to build a second brain that you will still be using a year from now' },
		{ name: 'URL', value: 'https://example.com/articles/a-second-brain-that-lasts' },
		{ name: 'Type', value: 'Article' },
	]
</script>

{#snippet rows(cut: boolean, as: Layout)}
	<dl class="props">
		{#each PROPS as p (p.name)}
			<div class="prop {as === 'stacked' ? 'grid-cols-1' : 'grid-cols-[4.5rem_minmax(0,1fr)]'}">
				<dt>{p.name}</dt>
				<dd class:cut>{p.value}</dd>
			</div>
		{/each}
	</dl>
{/snippet}

<Compare dontNote="The Name and the URL end in an ellipsis. The rest can’t be read without opening the value." okNote="Every value wraps to as many lines as it needs. Switch to Stacked: the name keeps its own line and the value gets the full width. In a real app that switch would be Layout in each property name’s menu.">
	{#snippet dont()}{@render rows(true, 'row')}{/snippet}
	{#snippet ok()}
		<div class="kept">
			<div>
				<SegmentedControl
					bind:value={layout}
					label="Layout"
					options={[
						{ value: 'row', label: 'Side by side', icon: 'lucide:columns-2' },
						{ value: 'stacked', label: 'Stacked', icon: 'lucide:rows-2' },
					]}
				/>
			</div>
			{@render rows(false, layout)}
		</div>
	{/snippet}
</Compare>

<style>
	.kept {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
	.props {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-0-5);
		margin: 0;
	}
	.prop {
		display: grid;
		column-gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	dt,
	dd {
		margin: 0;
		min-width: 0;
		padding-block: var(--parasol-space-1);
	}
	dt {
		color: var(--muted-foreground);
	}
	dd {
		color: var(--foreground);
		overflow-wrap: anywhere;
	}
	.cut {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
