<!--
  A rule broken and kept, side by side (stacked in a narrow pane). Each side is named in words and
  with an icon, not by colour alone, and can carry a line saying what to look at.
-->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { Snippet } from 'svelte'

	let {
		dont,
		ok,
		dontNote,
		okNote,
		dontLabel = 'Don’t',
		okLabel = 'Do',
	}: {
		dont: Snippet
		ok: Snippet
		dontNote?: string
		okNote?: string
		dontLabel?: string
		okLabel?: string
	} = $props()
</script>

<div class="compare grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
	<figure class="side" data-side="dont">
		<figcaption class="font-medium"><ParasolIcon name="lucide:circle-x" class="size-4" />{dontLabel}</figcaption>
		<div class="stage min-h-20">{@render dont()}</div>
		{#if dontNote}<p class="leading-snug">{dontNote}</p>{/if}
	</figure>
	<figure class="side" data-side="ok">
		<figcaption class="font-medium"><ParasolIcon name="lucide:circle-check" class="size-4" />{okLabel}</figcaption>
		<div class="stage min-h-20">{@render ok()}</div>
		{#if okNote}<p class="leading-snug">{okNote}</p>{/if}
	</figure>
</div>

<style>
	.compare {
		container-type: inline-size;
		display: grid;
		gap: var(--parasol-space-3);
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		min-width: 0;
		margin: 0;
	}
	figcaption {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1-5);
		font-size: var(--parasol-type-label);
	}
	[data-side='dont'] figcaption {
		color: var(--color-parasol-status-error);
	}
	[data-side='ok'] figcaption {
		color: var(--color-parasol-status-ok);
	}
	.stage {
		display: flex;
		flex-direction: column;
		justify-content: center;
		flex: 1;
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
	}
	p {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		text-wrap: pretty;
	}
</style>
