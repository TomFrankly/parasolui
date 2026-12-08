<!-- Rule 41: the same places, named by title-casing the slug and by the name the source gives. -->
<script lang="ts">
	import { humanize } from '@parasolui/ui/desktop'
	import Compare from '../../example/Compare.svelte'

	/** What an API returns: a slug, and usually a display name beside it. */
	const PLACES: { slug: string; name?: string }[] = [
		{ slug: 'o-brien-cafe', name: 'O’Brien Café' },
		{ slug: 'at-t', name: 'AT&T' },
		{ slug: 'sao-paulo', name: 'São Paulo' },
		{ slug: 'senor-frog-s', name: 'Señor Frog’s' },
		{ slug: 'harbor-view' },
	]
</script>

{#snippet list(fromSource: boolean)}
	<ul class="list">
		{#each PLACES as place (place.slug)}
			<li class="row">
				<span class="name">{fromSource ? (place.name ?? humanize(place.slug)) : humanize(place.slug)}</span>
				<code class="slug">{place.slug}</code>
			</li>
		{/each}
	</ul>
{/snippet}

<Compare dontNote="Every name is made from the slug. The apostrophes, the accents and the & are gone, and nothing can bring them back." okNote="The source’s own name is shown. Only the last row has none, so only it falls back to its slug.">
	{#snippet dont()}{@render list(false)}{/snippet}
	{#snippet ok()}{@render list(true)}{/snippet}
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
		justify-content: space-between;
		gap: var(--parasol-space-2);
		min-height: var(--parasol-row-h);
	}
	.name {
		font-size: var(--parasol-type-body);
	}
	.slug {
		font-size: var(--parasol-type-caption);
		color: var(--subtle-foreground);
	}
</style>
