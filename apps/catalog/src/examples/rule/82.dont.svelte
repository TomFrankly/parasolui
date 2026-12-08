<!-- Rule 82 broken on purpose: the picked tab and the highlighted row use the page's fills (--background, --accent), which in a dark theme sit darker than the popover. -->
<script lang="ts">
	import { pointerIntent } from '@parasolui/ui/pointer-intent'
	const SCOPES = ['All', 'Levels', 'Pieces', 'Sound']
	const ROWS = ['Mocha · Demo', 'Editing · Tech playground', 'Ice · Demo']
	let scope = $state('All')
	let at = $state(0)
</script>

<div class="pop" role="dialog" aria-label="Search">
	<div class="track" role="radiogroup" aria-label="Scope">
		{#each SCOPES as s (s)}
			<button type="button" role="radio" aria-checked={scope === s} class="tab" class:on={scope === s} onclick={() => (scope = s)}>{s}</button>
		{/each}
	</div>
	<div role="listbox" aria-label="Results" {@attach pointerIntent({ onhover: (row) => (at = Number(row.dataset.index)) })}>
		{#each ROWS as r, i (r)}
			<button type="button" role="option" aria-selected={i === at} class="row" data-index={i} class:on={i === at}>{r}</button>
		{/each}
	</div>
</div>

<style>
	.pop {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		inline-size: fit-content;
		padding: var(--parasol-space-2);
		border-radius: var(--radius-md);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--parasol-elevation-popover-ring, 0 0 0 1px var(--border));
	}
	/* Page-level fills: tuned for the page, so on a lighter popover they sink into holes. */
	.track {
		display: flex;
		gap: var(--parasol-space-1);
	}
	.tab {
		flex: 1;
		height: var(--parasol-control-h-xs);
		padding-inline: var(--parasol-space-2);
		border-radius: calc(var(--radius-md) - 2px);
		color: var(--muted-foreground);
		font-size: var(--text-label, 0.75rem);
	}
	.tab.on {
		background: var(--background);
		color: var(--foreground);
	}
	.row {
		display: block;
		width: 100%;
		padding: var(--parasol-space-1) var(--parasol-space-2);
		border-radius: var(--radius-sm);
		text-align: left;
	}
	.row.on {
		background: var(--accent);
	}
</style>
