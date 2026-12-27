<!-- Rule 13: the same scrolling card with `scrollbar-width` set to thin, and with nothing set. -->
<script lang="ts">
	import Compare from '../../example/Compare.svelte'
	import Classic from './13.dont.svelte'

	const LINES = [
		'Call the printer about the proofs.',
		'Send the invoice for March.',
		'Book the room for Thursday.',
		'Reply to the venue.',
		'Order more labels.',
		'Back up the photo library.',
		'Renew the domain.',
		'Draft the agenda.',
		'Pick up the keys.',
	]
</script>

<Compare
	dontNote="This scroller sets scrollbar-width to thin. In Chrome that switches the app scrollbar off and the browser draws its own, track and all."
	okNote="Nothing is set on this scroller. It gets the app scrollbar: a thin thumb and no strip behind it. Scroll both and compare."
>
	{#snippet dont()}<Classic lines={LINES} />{/snippet}
	{#snippet ok()}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="well h-32 parasol-focus-inset" role="region" tabindex="0" aria-label="Notes, with the app scrollbar">
			{#each LINES as line (line)}<div class="leading-snug">{line}</div>{/each}
		</div>
	{/snippet}
</Compare>

<style>
	.well {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-2) var(--parasol-space-3);
		border-radius: var(--parasol-radius-8);
		background: var(--card);
		color: var(--card-foreground);
		font-size: var(--parasol-type-body);
		overflow-y: auto;
		overscroll-behavior-y: none;
	}
</style>
