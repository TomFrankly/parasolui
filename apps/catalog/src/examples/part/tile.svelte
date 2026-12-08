<!-- Tile: a short row to pick one of. The chosen tile keeps its fill under the pointer; one is disabled. -->
<script lang="ts">
	import { Tile } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import type { Hue } from '@parasolui/tokens/hues'

	type Stage = { id: string; name: string; caption: string; icon: IconName; hue: Hue; locked?: boolean }
	const STAGES: Stage[] = [
		{ id: 'bean', name: 'Bean', caption: 'Level 1', icon: 'lucide:leaf', hue: 'green' },
		{ id: 'espresso', name: 'Espresso', caption: 'Level 16', icon: 'lucide:flame', hue: 'orange' },
		{ id: 'mocha', name: 'Mocha', caption: 'Level 36', icon: 'lucide:coffee', hue: 'brown' },
		{ id: 'affogato', name: 'Affogato', caption: 'Locked', icon: 'lucide:star', hue: 'gray', locked: true },
	]
	let here = $state('espresso')
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-1">
		{#each STAGES as stage (stage.id)}
			<Tile name={stage.name} caption={stage.caption} selected={here === stage.id} disabled={stage.locked} onclick={() => (here = stage.id)}>
				{#snippet media()}
					<span class="pic size-14" style:background="var(--parasol-hue-{stage.hue}-tint)" style:color="var(--parasol-hue-{stage.hue}-text)"><ParasolIcon name={stage.icon} class="size-6" /></span>
				{/snippet}
			</Tile>
		{/each}
	</div>
	<p class="text-label text-muted-foreground">Pick a tile, then rest the pointer on it: the chosen fill stays. The last one is disabled.</p>
</div>

<style>
	.pic {
		display: grid;
		place-items: center;
		border-radius: var(--parasol-radius-8);
	}
</style>
