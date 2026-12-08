<!--
  Rule 100: one list of views. Don't: the sidebar lists the layouts and the toolbar has a second
  row of Table / List / Gallery / Board tabs. Do: the sidebar lists the source's saved views, and
  the toolbar's tabs are the same views; a view's layout is set from its menu.
-->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'

	const LAYOUTS = [
		['lucide:table', 'Table'],
		['lucide:list', 'List'],
		['lucide:layout-grid', 'Gallery'],
		['lucide:columns-3', 'Board'],
	]
	const VIEWS = [
		['lucide:table', 'All artworks'],
		['lucide:layout-grid', 'Gallery'],
		['lucide:columns-3', 'By century'],
	]
</script>

{#snippet app(key: 'dont' | 'ok')}
	{@const side = key === 'ok' ? VIEWS : LAYOUTS}
	{@const tabs = key === 'ok' ? VIEWS : LAYOUTS}
	<div class="app" data-testid="rule100-{key}">
		<nav>
			<p class="head">Collection</p>
			{#each side as [icon, name], i (name)}
				<p class="row" class:on={i === 0}><ParasolIcon name={icon} class="size-3.5" />{name}</p>
			{/each}
		</nav>
		<div class="main">
			<div class="tabs">
				{#each tabs as [icon, name], i (name)}
					<span class="tab" class:on={i === 0}><ParasolIcon name={icon} class="size-3.5" />{name}</span>
				{/each}
				{#if key === 'ok'}<span class="tab add"><ParasolIcon name="lucide:plus" class="size-3.5" /></span>{/if}
			</div>
			<div class="rows">
				{#each [0, 1, 2] as n (n)}<span></span>{/each}
			</div>
		</div>
	</div>
{/snippet}

<Compare dontNote="The four layouts in the sidebar and again as toolbar tabs: two switchers for one choice." okNote="The source’s saved views in the sidebar, and the same views as the toolbar’s tabs. A view’s layout is set from its menu.">
	{#snippet dont()}{@render app('dont')}{/snippet}
	{#snippet ok()}{@render app('ok')}{/snippet}
</Compare>

<style>
	.app {
		display: grid;
		grid-template-columns: calc(var(--parasol-space-12) * 3) 1fr;
		width: 100%;
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
		overflow: hidden;
		font-size: var(--parasol-type-label);
	}
	nav {
		display: grid;
		align-content: start;
		gap: var(--parasol-space-0-5);
		padding: var(--parasol-space-2);
		border-right: 1px solid var(--border);
		background: var(--muted);
	}
	.head {
		margin: 0 0 var(--parasol-space-1);
		padding: 0 var(--parasol-space-2);
		color: var(--subtle-foreground);
		font-size: var(--parasol-type-caption);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1-5);
		margin: 0;
		padding: var(--parasol-space-1) var(--parasol-space-2);
		border-radius: var(--parasol-radius-4);
		color: var(--muted-foreground);
		white-space: nowrap;
	}
	.row.on {
		background: var(--accent);
		color: var(--foreground);
	}
	.main {
		display: grid;
		align-content: start;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-2) var(--parasol-space-3);
		min-width: 0;
	}
	.tabs {
		display: flex;
		gap: var(--parasol-space-1);
		overflow: hidden;
		border-bottom: 1px solid var(--border);
		padding-bottom: var(--parasol-space-1-5);
	}
	.tab {
		display: inline-flex;
		align-items: center;
		gap: var(--parasol-space-1);
		padding: var(--parasol-space-0-5) var(--parasol-space-1-5);
		border-radius: var(--parasol-radius-4);
		color: var(--muted-foreground);
		white-space: nowrap;
	}
	.tab.on {
		background: var(--accent);
		color: var(--foreground);
	}
	.rows {
		display: grid;
		gap: var(--parasol-space-1-5);
	}
	.rows span {
		height: var(--parasol-space-2);
		border-radius: var(--parasol-radius-4);
		background: var(--muted);
	}
</style>
