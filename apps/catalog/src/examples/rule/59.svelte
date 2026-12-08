<!-- Rule 59: one card written with raw values and a hand-made button, one with the tokens and the kit Button. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import Compare from '../../example/Compare.svelte'
	import Raw from './59.dont.svelte'
</script>

<Compare dontNote="Raw px, a weight and a line height of its own, and a hand-made button. Compare Sync now with the kit’s Later beside it: another height, another text size, its own hover and focus ring." okNote="Sizes, type and spacing are tokens and both buttons are the kit’s. They share a height and a text size. Point at each, then Tab to them.">
	{#snippet dont()}<Raw />{/snippet}
	{#snippet ok()}
		<div class="card">
			<p class="title font-semibold">Sync is paused</p>
			<p class="text leading-snug">Changes stay on this computer until you sync.</p>
			<div class="actions">
				<Button size="sm">Sync now</Button>
				<Button size="sm" variant="secondary">Later</Button>
			</div>
		</div>
	{/snippet}
</Compare>

<style>
	.card {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-8);
		background: var(--card);
		color: var(--card-foreground);
		box-shadow: var(--shadow-parasol-sm);
	}
	p {
		margin: 0;
	}
	.title {
		font-size: var(--parasol-type-title);
		color: var(--foreground-strong);
	}
	.text {
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
	.actions {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		margin-top: var(--parasol-space-2);
	}
</style>
