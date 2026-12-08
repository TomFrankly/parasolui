<!-- Rule 49: one description as a hand-styled paragraph and as the kit's Prose. -->
<script lang="ts">
	import { Prose } from '@parasolui/ui/desktop'
	import Compare from '../../example/Compare.svelte'

	const TEXT = 'A ceramic mug with a wide handle. It keeps a drink warm for about an hour, and it is happiest on a desk near a window.'
	const NOTE = 'Hand wash only.'
</script>

<Compare dontNote="A paragraph styled on the spot: small, tight lines, a faint color. The next screen will pick something else." okNote="Prose: the body size and line height and a text role. In a wide pane the line stops at a readable length.">
	{#snippet dont()}
		<div class="stack">
			<p class="mine text-caption leading-none">{TEXT}</p>
			<p class="mine text-caption leading-none">{NOTE}</p>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="stack">
			<Prose>{TEXT}</Prose>
			<Prose tone="muted">{NOTE}</Prose>
		</div>
	{/snippet}
</Compare>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
	.mine {
		margin: 0;
		color: var(--subtle-foreground);
	}
</style>
