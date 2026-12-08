<!--
  Rule 5 is about a browser extension's Dev Tools panel, which a desktop app doesn't have. This is the
  closest thing here: a tool list where one tool's icon name isn't in the bundle. The gap is drawn
  as an empty slot on purpose (ParasolIcon draws nothing for a name its app never registered).
-->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import Compare from '../../example/Compare.svelte'

	const TOOLS: { label: string; icon: IconName }[] = [
		{ label: 'Tokens', icon: 'lucide:palette' },
		{ label: 'Editor modes', icon: 'lucide:toggle-right' },
		{ label: 'Logs', icon: 'lucide:terminal' },
		{ label: 'Experiments', icon: 'lucide:flask-conical' },
	]
</script>

{#snippet list(missing: string | null)}
	<ul class="list">
		{#each TOOLS as tool (tool.label)}
			<li class="row">
				<span class="slot">{#if tool.label !== missing}<ParasolIcon name={tool.icon} class="size-4" />{/if}</span>
				{tool.label}
			</li>
		{/each}
	</ul>
{/snippet}

<Compare dontNote="Editor modes has an icon name, but the icon isn’t in the bundle, so the row shows a gap." okNote="Every tool shows an icon, and each one is in the set the app ships.">
	{#snippet dont()}{@render list('Editor modes')}{/snippet}
	{#snippet ok()}{@render list(null)}{/snippet}
</Compare>
<p class="caption leading-snug">An illustration: the rule is about the Dev Tools panel in a browser extension.</p>

<style>
	.list {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.slot {
		display: flex;
		flex: none;
		width: var(--parasol-space-4);
		color: var(--muted-foreground);
	}
	.caption {
		margin: var(--parasol-space-3) 0 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
