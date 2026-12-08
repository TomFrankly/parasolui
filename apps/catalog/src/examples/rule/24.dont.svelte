<!--
  Rule 24 broken on purpose, three ways: an outline removed with nothing in its place, a home-made
  halo in another colour, and rows whose ring is drawn outside them in a box that clips it.
-->
<script lang="ts">
	const ROWS = ['Inbox', 'Drafts']
</script>

<div class="stack">
	<div class="line">
		<button type="button" class="plain gone">Save</button>
		<button type="button" class="plain halo">Share</button>
	</div>
	<div class="clip">
		{#each ROWS as row (row)}
			<div class="row" role="button" tabindex="0">{row}</div>
		{/each}
	</div>
</div>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-2);
	}
	.plain {
		height: var(--parasol-control-h-md);
		padding: 0 var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--parasol-tint-active);
		font-size: var(--parasol-type-body);
	}
	.gone:focus-visible {
		outline: none;
	}
	.halo:focus-visible {
		outline: none;
		box-shadow: 0 0 0 4px color-mix(in oklab, var(--color-parasol-status-warn) 60%, transparent);
	}
	.clip {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border-radius: var(--parasol-radius-8);
		background: var(--card);
	}
	.row {
		display: flex;
		align-items: center;
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		font-size: var(--parasol-type-body);
		cursor: default;
	}
</style>
