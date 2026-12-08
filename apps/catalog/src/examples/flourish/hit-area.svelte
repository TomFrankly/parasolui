<!-- Hit area beyond the icon: kit icon Buttons, with a switch that paints each one's invisible 24px target. -->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Button } from '@parasolui/ui/button'
	import { Switch } from '@parasolui/ui/switch'
	import { shellTooltip } from '@parasolui/ui/desktop'

	let show = $state(true)
	let clicks = $state(0)
	const icons = ['lucide:copy', 'lucide:pencil', 'lucide:trash-2', 'lucide:x']
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={show} aria-label="Show the hit areas" />Show the hit areas</label>
	<div class="scene" data-show={show || undefined}>
		{#each icons as icon (icon)}
			<!-- An 18px button, as a compact toolbar or a tag's remove draws it. -->
			<Button variant="ghost" size="icon-xs" class="size-4.5" aria-label="Try me" {@attach shellTooltip('Try me')} onclick={() => clicks++}><ParasolIcon name={icon} class="size-3" /></Button>
		{/each}
		<span class="count">{clicks} {clicks === 1 ? 'click' : 'clicks'}</span>
	</div>
	<p class="caption">
		Each button is drawn at 18px, but its target is 24 × 24 px around its center, so a click just outside the icon still counts. A button
		that is 24px or bigger already gets nothing extra.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.scene {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-3);
		&[data-show] :global([data-slot='button'])::before {
			background: color-mix(in oklab, var(--primary) 18%, transparent);
			border-radius: var(--parasol-radius-4);
		}
	}
	.count {
		margin-inline-start: var(--parasol-space-2);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
