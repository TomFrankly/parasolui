<!-- Rule 56 broken on purpose: the selected tab goes bold, so every tab after it shifts. -->
<script lang="ts">
	let { tabs }: { tabs: string[] } = $props()
	let picked = $state('Overview')
</script>

<div class="tabs" role="tablist" aria-label="Sections, selected in bold">
	{#each tabs as tab (tab)}
		<button type="button" class="tab" role="tab" aria-selected={tab === picked} onclick={() => (picked = tab)}>{tab}</button>
	{/each}
	<span class="mark" aria-hidden="true">▏</span>
</div>

<style>
	.tabs {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-3);
	}
	.tab {
		height: var(--parasol-control-h-md);
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
		cursor: pointer;
	}
	.tab[aria-selected='true'] {
		font-weight: 700;
		color: var(--foreground-strong);
	}
	.mark {
		color: var(--subtle-foreground);
	}
</style>
