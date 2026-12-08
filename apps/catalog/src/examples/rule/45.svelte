<!-- Rule 45: point along each toolbar. One has three hover colours; the other has the kit's one. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import Compare from '../../example/Compare.svelte'
	import Mixed from './45.dont.svelte'

	const TOOLS: { label: string; icon: IconName }[] = [
		{ label: 'Bold', icon: 'lucide:bold' },
		{ label: 'Italic', icon: 'lucide:italic' },
		{ label: 'Underline', icon: 'lucide:underline' },
	]
</script>

<Compare dontNote="Each button was styled where it was written: a blue hover, a hard gray, one too faint to see." okNote="Every icon button is the kit Button (ghost), so they all hover with --parasol-icon-hover-bg.">
	{#snippet dont()}<Mixed />{/snippet}
	{#snippet ok()}
		<div class="bar">
			{#each TOOLS as t (t.label)}
				<Button variant="ghost" size="icon-sm" aria-label={t.label} {@attach shellTooltip(t.label)}><ParasolIcon name={t.icon} class="size-4" /></Button>
			{/each}
		</div>
	{/snippet}
</Compare>

<style>
	.bar {
		display: flex;
		justify-content: center;
		gap: var(--parasol-space-1);
	}
</style>
