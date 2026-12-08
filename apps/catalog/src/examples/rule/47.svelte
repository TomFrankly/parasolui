<!-- Rule 47: type a slug and a count. One side prints them as they arrive; the other sends them through the kit's formatters. -->
<script lang="ts">
	import { formatCount, formatOf, humanize } from '@parasolui/ui/desktop'
	import { Input } from '@parasolui/ui/input'
	import { Tag } from '@parasolui/ui/tag'
	import Compare from '../../example/Compare.svelte'

	let slug = $state('special-attack')
	let typed = $state('1351')
	const total = $derived(Number(typed.replace(/\D/g, '')) || 0)
	const at = $derived(Math.min(4, total))
</script>

<div class="fields grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))]">
	<label class="field">A slug from the data<Input bind:value={slug} spellcheck={false} /></label>
	<label class="field">A count from the data<Input bind:value={typed} inputmode="numeric" /></label>
</div>

<Compare dontNote="The data as it arrived: a lowercase slug with hyphens, and numbers with no separators." okNote="humanize makes the words (Tag does it with slug). formatCount and formatOf add the separators.">
	{#snippet dont()}
		<dl class="out grid-cols-[auto_1fr]">
			<dt>Name</dt><dd>{slug}</dd>
			<dt>Tag</dt><dd><Tag label={slug || '…'} hue="blue" /></dd>
			<dt>Count</dt><dd>{total}</dd>
			<dt>Position</dt><dd>{at} of {total}</dd>
		</dl>
	{/snippet}
	{#snippet ok()}
		<dl class="out grid-cols-[auto_1fr]">
			<dt>Name</dt><dd>{humanize(slug)}</dd>
			<dt>Tag</dt><dd><Tag label={slug || '…'} hue="blue" slug /></dd>
			<dt>Count</dt><dd>{formatCount(total)}</dd>
			<dt>Position</dt><dd>{formatOf(at, total)}</dd>
		</dl>
	{/snippet}
</Compare>

<style>
	.fields {
		display: grid;
		gap: var(--parasol-space-3);
		margin-bottom: var(--parasol-space-3);
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.out {
		display: grid;
		align-items: center;
		gap: var(--parasol-space-2) var(--parasol-space-3);
		margin: 0;
		font-size: var(--parasol-type-body);
	}
	dt {
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	dd {
		display: flex;
		min-width: 0;
		margin: 0;
		overflow-wrap: anywhere;
		font-variant-numeric: tabular-nums;
	}
</style>
