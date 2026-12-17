<!--
  Rule 12: one button opens a panel inside a card, in both versions. One transitions the panel's
  width, so its own text rewraps every frame. The other uses the kit's reveal: laid out once at its
  final width, then a clip and a slide. (A window column, like the Sidebar, is the exception.)
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { tokenMs, reveal } from '@parasolui/ui/motion'
	import Compare from '../../example/Compare.svelte'
	import Widened from './12.dont.svelte'

	let open = $state(false)
	/** The `page` step as the page sees it now: 0 under reduced motion, so reveal skips the motion. */
	const pageMs = () => tokenMs(document.documentElement, '--parasol-duration-page')
</script>

<div class="bar">
	<Button size="sm" variant="secondary" aria-pressed={open} onclick={() => (open = !open)}>{open ? 'Close the panels' : 'Open the panels'}</Button>
</div>

<Compare dontNote="The width is animated and nothing holds the panel's text at its final width: watch its words jump from line to line while it moves." okNote="The kit’s reveal. The layout changes once, to its final state. The panel is uncovered with a clip and the card's text slides over with a transform, already wrapped.">
	{#snippet dont()}<Widened {open} />{/snippet}
	{#snippet ok()}
		<div class="split h-28">
			{#if open}
				<aside class="side w-26" transition:reveal={{ axis: 'x', duration: pageMs() }}>Filters: unread, starred, has files, from people you follow</aside>
			{/if}
			<p class="main">The card wraps its text to the room it has. Watch the panel's own words while it opens.</p>
		</div>
	{/snippet}
</Compare>

<style>
	.bar {
		display: flex;
		margin-bottom: var(--parasol-space-3);
	}
	.split {
		display: flex;
		overflow: hidden;
		font-size: var(--parasol-type-label);
	}
	.side {
		flex: none;
		box-sizing: border-box;
		padding-right: var(--parasol-space-3);
		color: var(--muted-foreground);
	}
	.main {
		flex: 1;
		min-width: 0;
		margin: 0;
	}
</style>
