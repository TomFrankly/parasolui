<!-- Rule 55: the same four collections with borrowed icons, and with icons that are the thing. -->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import Compare from '../../example/Compare.svelte'

	const THINGS: { label: string; wrong: IconName; right: IconName }[] = [
		{ label: 'Books', wrong: 'lucide:zap', right: 'lucide:book-open' },
		{ label: 'Films', wrong: 'lucide:star', right: 'lucide:film' },
		{ label: 'Notes', wrong: 'lucide:hash', right: 'lucide:file-text' },
		{ label: 'People', wrong: 'lucide:circle', right: 'lucide:users' },
	]
</script>

{#snippet list(side: 'wrong' | 'right')}
	<ul class="list">
		{#each THINGS as thing (thing.label)}
			<li class="row"><ParasolIcon name={thing[side]} class="size-4" />{thing.label}</li>
		{/each}
	</ul>
{/snippet}

<Compare dontNote="Cover the words and guess: a zap, a star, a hash, a circle. None of them says what the row holds." okNote="Cover the words again. A book, a film strip, a page and people: each icon is the object.">
	{#snippet dont()}{@render list('wrong')}{/snippet}
	{#snippet ok()}{@render list('right')}{/snippet}
</Compare>

<style>
	.list {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
</style>
