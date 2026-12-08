<!-- Rule 39 broken on purpose: a data list that renders every row it has, whether or not it is in view. -->
<script lang="ts">
	import { ListRow } from '@parasolui/ui/desktop'

	let { rows }: { rows: { id: string; title: string; meta: string }[] } = $props()
	let picked = $state<string | null>(null)
</script>

<div class="list" role="listbox" aria-label="Notes, every row rendered" tabindex="0">
	{#each rows as row (row.id)}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<div class="row" role="option" tabindex="-1" aria-selected={row.id === picked} onclick={() => (picked = row.id)}>
			<ListRow title={row.title} meta={row.meta} />
		</div>
	{/each}
</div>

<style>
	.list {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding-inline: var(--parasol-inset);
	}
	.row {
		display: flex;
		align-items: center;
		height: var(--parasol-row-h);
		padding: 0 0.5rem;
		border-radius: var(--parasol-radius-6);
		cursor: default;
	}
	.row[aria-selected='true'] {
		background: var(--parasol-tint-active);
	}
</style>
