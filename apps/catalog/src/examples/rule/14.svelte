<!-- Rule 14: star a row in each list. Without a reserved slot the date jumps; with one nothing moves. -->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'
	import { press } from '../../press'

	const ROWS = [
		{ id: 'a', title: 'Quarterly plan', date: 'Mar 3' },
		{ id: 'b', title: 'Offsite notes', date: 'Mar 1' },
		{ id: 'c', title: 'Hiring loop', date: 'Feb 27' },
	]
	let starred = $state<Record<string, boolean>>({ b: true })
</script>

{#snippet list(reserve: boolean)}
	<div class="list">
		{#each ROWS as row (row.id)}
			<div class="row parasol-focus-inset" role="button" tabindex="0" aria-pressed={!!starred[row.id]} {@attach press(() => (starred[row.id] = !starred[row.id]))}>
				<span class="title">{row.title}</span>
				<span class="date">{row.date}</span>
				{#if reserve}
					<span class="slot" aria-hidden="true">{#if starred[row.id]}<ParasolIcon name="lucide:star" class="size-4" />{/if}</span>
				{:else if starred[row.id]}
					<ParasolIcon name="lucide:star" class="size-4" />
				{/if}
			</div>
		{/each}
	</div>
{/snippet}

<Compare dontNote="Click a row to star it. The star takes room only when it shows, so that row’s date sits further left than the others." okNote="Every row keeps a star-sized slot at its end. Star and unstar: the dates stay in one column.">
	{#snippet dont()}{@render list(false)}{/snippet}
	{#snippet ok()}{@render list(true)}{/snippet}
</Compare>

<style>
	.list {
		display: flex;
		flex-direction: column;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		text-align: start;
		cursor: pointer;
		&:hover {
			background: var(--parasol-tint-hover);
		}
	}
	.title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.date {
		font-size: var(--parasol-type-label);
		color: var(--subtle-foreground);
		font-variant-numeric: tabular-nums;
	}
	.slot {
		display: flex;
		flex: none;
		width: var(--parasol-space-4);
	}
</style>
