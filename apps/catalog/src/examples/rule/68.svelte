<!--
  Rule 68: a small editor frame with a Focus mode that slides its top bar away (a scene of an
  app's Focus mode). Turn Focus on, then point at the frame's top edge: one
  bar comes back with only ⋯, the other with an "Exit focus mode" button left of it.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Prose, shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'

	type Mode = { focus: boolean }
	const silent = $state<Mode>({ focus: false })
	const shown = $state<Mode>({ focus: false })
</script>

{#snippet editor(mode: Mode, exit: boolean)}
	<div class="scene min-h-44" data-focus={mode.focus || undefined}>
		<div class="top">
			<div class="bar">
				<span class="title font-medium">Draft</span>
				{#if exit}
					<span class="exit" data-on={mode.focus || undefined}>
						<Button variant="ghost" size="icon-sm" aria-label="Exit focus mode" {@attach shellTooltip('Exit focus mode')} onclick={() => (mode.focus = false)}><ParasolIcon name="lucide:focus" class="size-4" /></Button>
					</span>
				{/if}
				<!-- ⋯ stands in for the menu that holds the mode's switch. -->
				<Button variant="ghost" size="icon-sm" aria-label="More" {@attach shellTooltip(mode.focus ? 'More: turn Focus off' : 'More')} onclick={() => (mode.focus = false)}><ParasolIcon name="lucide:ellipsis" class="size-4" /></Button>
			</div>
		</div>
		<div class="body">
			<Prose>The first draft is for getting it down. The second is for making it clear.</Prose>
			{#if mode.focus}
				<Prose tone="muted">Focus is on and the bar is gone. Point at the top edge of this frame.</Prose>
			{:else}
				<div><Button size="sm" variant="secondary" onclick={() => (mode.focus = true)}>Turn on Focus</Button></div>
			{/if}
		</div>
	</div>
{/snippet}

<Compare dontNote="Turn on Focus, then point at the top edge. The bar comes back with only ⋯. Nothing says the mode is on or how to leave it; you have to guess that the way out is in that menu." okNote="Turn on Focus, then point at the top edge. The mode’s own icon sits just left of ⋯, the same size, named “Exit focus mode”. Click it: the mode ends and the button fades out.">
	{#snippet dont()}{@render editor(silent, false)}{/snippet}
	{#snippet ok()}{@render editor(shown, true)}{/snippet}
</Compare>

<style>
	.scene {
		position: relative;
		overflow: hidden;
		border-radius: var(--parasol-radius-6);
		box-shadow: 0 0 0 1px var(--border);
	}
	/* The top edge: it keeps its place, so the pointer (or focus) there brings the bar back. */
	.top {
		position: absolute;
		inset: 0 0 auto;
		z-index: 1;
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		height: calc(var(--parasol-control-h-md) + var(--parasol-space-2));
		padding: 0 var(--parasol-space-2) 0 var(--parasol-space-3);
		background: var(--background);
		box-shadow: inset 0 -1px 0 var(--border);
		transition: transform var(--parasol-duration-slow) var(--parasol-ease-standard);
	}
	.scene[data-focus] .top:not(:hover):not(:focus-within) .bar {
		transform: translateY(-100%);
	}
	.title {
		flex: 1;
		min-width: 0;
		font-size: var(--parasol-type-body);
		color: var(--foreground-strong);
	}
	/* The exit button's room is always there; it fades in with the mode and out when it ends. */
	.exit {
		display: flex;
		opacity: 0;
		visibility: hidden;
		transition:
			opacity var(--parasol-duration-slow) var(--parasol-ease-standard),
			visibility 0s linear var(--parasol-duration-slow);
	}
	.exit[data-on] {
		opacity: 1;
		visibility: visible;
		transition-delay: 0s;
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
		padding: calc(var(--parasol-control-h-md) + var(--parasol-space-4)) var(--parasol-space-3) var(--parasol-space-3);
	}
	@media (prefers-reduced-motion: reduce) {
		.bar,
		.exit {
			transition: none;
		}
	}
</style>
