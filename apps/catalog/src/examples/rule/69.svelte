<!-- Rule 69: one card with its colours written in, one with tokens, each drawn in Light and in Dark. -->
<script lang="ts">
	import Compare from '../../example/Compare.svelte'
	import Literal from './69.dont.svelte'

	const SCENES = [
		{ label: 'Light', scope: 'light-mode', scheme: 'light' },
		{ label: 'Dark', scope: 'ui-lab-dark', scheme: 'dark' },
	]
</script>

<Compare dontNote="The card’s white, its ink, its line and its link blue are literals. In Dark it stays a white slab, and its link keeps the light theme’s blue." okNote="The same card with a token for every color. One piece of markup follows both themes.">
	{#snippet dont()}<Literal />{/snippet}
	{#snippet ok()}
		<div class="pair">
			{#each SCENES as scene (scene.label)}
				<div class="page {scene.scope}" style:color-scheme={scene.scheme}>
					<span class="theme">{scene.label}</span>
					<div class="card">
						<span class="title font-medium">Reading list</span>
						<span class="meta">12 pages. <span class="link">Open</span></span>
					</div>
				</div>
			{/each}
		</div>
	{/snippet}
</Compare>

<style>
	.pair {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1-5);
		padding: var(--parasol-space-2) var(--parasol-space-3) var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
		box-shadow: inset 0 0 0 1px var(--border);
	}
	.theme {
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	.card {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-0-5);
		padding: var(--parasol-space-2) var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--card);
		color: var(--card-foreground);
		box-shadow: inset 0 0 0 1px var(--border);
	}
	.title {
		font-size: var(--parasol-type-body);
	}
	.meta {
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.link {
		color: var(--primary-text);
	}
</style>
