<!--
  Rule 44: a toolbar and a rail of icon buttons, each divided into groups. One side spaces a plain
  Separator by hand; the other uses <Separator variant="rail"> and gives the container the gap.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import { Separator } from '@parasolui/ui/separator'
	import Compare from '../../example/Compare.svelte'

	type Tool = { label: string; icon: IconName }
	const GROUPS: Tool[][] = [
		[
			{ label: 'Select', icon: 'lucide:mouse-pointer-2' },
			{ label: 'Highlight', icon: 'lucide:highlighter' },
			{ label: 'Erase', icon: 'lucide:eraser' },
		],
		[
			{ label: 'Undo', icon: 'lucide:undo-2' },
			{ label: 'Redo', icon: 'lucide:redo-2' },
		],
	]
</script>

{#snippet tools(group: Tool[])}
	{#each group as t (t.label)}
		<Button variant="ghost" size="icon-sm" aria-label={t.label} {@attach shellTooltip(t.label)}><ParasolIcon name={t.icon} class="size-4" /></Button>
	{/each}
{/snippet}

<Compare dontNote="Each line got a margin by eye. In the toolbar the gap before the line is wider than the gap after it. In the rail the line runs edge to edge and sits tight on the button below." okNote="The same Separator with variant=“rail”. In the toolbar it keeps its own equal margins. In the rail it is inset to the icon column and sits in the middle of the container’s gap.">
	{#snippet dont()}
		<div class="scene">
			<div class="rail by-hand" role="toolbar" aria-orientation="vertical" aria-label="Tools, rail, spaced by hand">
				{@render tools(GROUPS[0])}
				<Separator class="mt-3 mb-0.5" />
				{@render tools(GROUPS[1])}
			</div>
			<div class="bar by-hand" role="toolbar" aria-label="Tools, toolbar, spaced by hand">
				{@render tools(GROUPS[0])}
				<Separator orientation="vertical" class="ml-3 mr-0.5" />
				{@render tools(GROUPS[1])}
			</div>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="scene">
			<div class="rail" role="toolbar" aria-orientation="vertical" aria-label="Tools, rail">
				{@render tools(GROUPS[0])}
				<Separator variant="rail" />
				{@render tools(GROUPS[1])}
			</div>
			<div class="bar" role="toolbar" aria-label="Tools, toolbar">
				{@render tools(GROUPS[0])}
				<Separator variant="rail" orientation="vertical" />
				{@render tools(GROUPS[1])}
			</div>
		</div>
	{/snippet}
</Compare>

<style>
	.scene {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: center;
		gap: var(--parasol-space-3);
	}
	.rail,
	.bar {
		display: flex;
		padding: var(--parasol-space-1);
		border-radius: var(--parasol-radius-8);
		background: var(--card);
		box-shadow: var(--shadow-parasol-sm);
	}
	/* A rail gives its rows one gap; the horizontal rail Separator takes its space from it. */
	.rail {
		flex-direction: column;
		gap: var(--parasol-space-1-5);
	}
	/* A toolbar's buttons sit close; the vertical rail Separator brings its own margins. */
	.bar {
		align-items: center;
		gap: var(--parasol-space-0-5);
	}
	.rail.by-hand {
		gap: var(--parasol-space-0-5);
	}
</style>
