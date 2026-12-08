<!-- settingsActions: the catalog's Settings pages, as the palette lists them. Open the palette and type "settings" or "theme". -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { settingsActions } from '@parasolui/ui/desktop'
	import { settingsPages, ui } from '../../ui.svelte'

	const rows = settingsActions(settingsPages, (id) => ((ui.settingsPage = id), (ui.settings = true)))
</script>

<div class="flex flex-col gap-2">
	<ul class="rows">
		{#each rows as row (row.id)}
			<li><Button size="sm" variant="ghost" onclick={row.run}>{row.label}</Button><span class="found">found by {row.aliases?.slice(0, 3).join(', ')}…</span></li>
		{/each}
	</ul>
	<div><Button size="sm" variant="secondary" onclick={() => (ui.palette = true)}>Open the palette</Button></div>
	<p class="caption">Type “theme” in the palette: Set theme… comes first, Appearance settings after it.</p>
</div>

<style>
	.rows {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rows li {
		display: flex;
		align-items: center;
		gap: var(--parasol-gap);
	}
	.found,
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
