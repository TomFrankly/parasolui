<!--
  Rule 12: one button opens a sidebar in both panes. One transitions the sidebar's width, so the
  text rewraps every frame. The other uses the kit's reveal: laid out once, then a clip and a slide.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { tokenMs } from '@parasolui/ui/motion/flip'
	import { reveal } from '@parasolui/ui/motion/reveal'
	import Compare from '../../example/Compare.svelte'
	import Widened from './12.dont.svelte'

	let open = $state(false)
	/** The `page` step as the page sees it now: 0 under reduced motion, so reveal skips the motion. */
	const pageMs = () => tokenMs(document.documentElement, '--parasol-duration-page')
</script>

<div class="bar">
	<Button size="sm" variant="secondary" aria-pressed={open} onclick={() => (open = !open)}>{open ? 'Close the sidebars' : 'Open the sidebars'}</Button>
</div>

<Compare dontNote="The width is animated. Both panes are laid out again on every frame: watch the words jump from line to line while it moves." okNote="The kit’s reveal. The layout changes once, to its final state. The sidebar is uncovered with a clip and the text slides over with a transform, already wrapped.">
	{#snippet dont()}<Widened {open} />{/snippet}
	{#snippet ok()}
		<div class="split h-28">
			{#if open}
				<aside class="side w-26" transition:reveal={{ axis: 'x', duration: pageMs() }}>Filters: unread, starred, has files</aside>
			{/if}
			<p class="main">The main pane wraps its text to the room it has. Watch these lines while the sidebar opens.</p>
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
