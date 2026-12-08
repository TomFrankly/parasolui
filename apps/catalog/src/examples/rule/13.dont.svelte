<!-- Rule 13 broken on purpose: `scrollbar-width: thin` on a scroller switches the app scrollbar off. -->
<script lang="ts">
	let { lines }: { lines: string[] } = $props()
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="well h-32 parasol-focus-inset" role="region" tabindex="0" aria-label="Notes, with scrollbar-width set">
	{#each lines as line (line)}<div class="leading-snug">{line}</div>{/each}
</div>

<style>
	.well {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-2) var(--parasol-space-3);
		border-radius: var(--parasol-radius-8);
		background: var(--card);
		color: var(--card-foreground);
		font-size: var(--parasol-type-body);
		overflow-y: auto;
		scrollbar-width: thin;
	}
</style>
