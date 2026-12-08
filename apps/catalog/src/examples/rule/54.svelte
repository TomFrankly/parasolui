<!-- Rule 54: a favourite star in the warm status tone, beside a category that is and isn't the same hue. -->
<script lang="ts">
	import type { Hue } from '@parasolui/tokens/hues'
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Tag } from '@parasolui/ui/tag'
	import Compare from '../../example/Compare.svelte'

	const ROWS: { id: string; title: string; label: string; clash: Hue; clear: Hue }[] = [
		{ id: 'a', title: 'Quarterly plan', label: 'Finance', clash: 'amber', clear: 'teal' },
		{ id: 'b', title: 'Offsite notes', label: 'Travel', clash: 'blue', clear: 'blue' },
		{ id: 'c', title: 'Budget review', label: 'Finance', clash: 'amber', clear: 'teal' },
		{ id: 'd', title: 'Hiring loop', label: 'People', clash: 'violet', clear: 'violet' },
	]
	let starred = $state<Record<string, boolean>>({ a: true, d: true })
	const ON = 'color: var(--color-parasol-status-warn); fill: currentColor'
</script>

{#snippet list(clash: boolean)}
	<div class="list">
		{#each ROWS as row (row.id)}
			<div class="row">
				<span class="title">{row.title}</span>
				<Tag label={row.label} hue={clash ? row.clash : row.clear} size="sm" />
				<Button variant="ghost" size="icon-sm" aria-label="Favorite {row.title}" aria-pressed={!!starred[row.id]} onclick={() => (starred[row.id] = !starred[row.id])}>
					<ParasolIcon name="lucide:star" class="size-4" style={starred[row.id] ? ON : undefined} />
				</Button>
			</div>
		{/each}
	</div>
{/snippet}

<Compare dontNote="Amber means favorite, and Finance is amber too. Glance down the list: which rows are favorites? Star Budget review and it gets worse." okNote="The star keeps the warm tone to itself and Finance takes another hue. Star and unstar rows: the favorites are the only warm marks.">
	{#snippet dont()}{@render list(true)}{/snippet}
	{#snippet ok()}{@render list(false)}{/snippet}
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
		min-height: var(--parasol-row-h);
		font-size: var(--parasol-type-body);
	}
	.title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
