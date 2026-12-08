<!-- Rule 69 broken on purpose: a card whose fill, text, line and link are colour literals, in Light and in Dark. -->
<script lang="ts">
	const SCENES = [
		{ label: 'Light', scope: 'light-mode', scheme: 'light' },
		{ label: 'Dark', scope: 'ui-lab-dark', scheme: 'dark' },
	]
</script>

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
		background: #ffffff;
		color: #1f1f1f;
		box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.12);
	}
	.title {
		font-size: var(--parasol-type-body);
	}
	.meta {
		font-size: var(--parasol-type-label);
		color: #666;
	}
	.link {
		color: #2a5fc4;
	}
</style>
