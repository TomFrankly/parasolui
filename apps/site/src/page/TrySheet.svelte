<!--
  A phone's way to try a section that is still on the page (sections/mount.ts): the same section,
  live, in the kit's bottom sheet. A tap on the scrim or Escape closes it.
-->
<script lang="ts">
	import type { Component } from 'svelte'
	import * as Sheet from '@parasolui/ui/sheet'

	let { title, Section, onclosed }: { title: string; Section: Component; onclosed: () => void } = $props()
	let open = $state(true)
</script>

<Sheet.Root bind:open onOpenChangeComplete={(on) => on || onclosed()}>
	<Sheet.Content side="bottom" class="lp-try">
		<Sheet.Header>
			<Sheet.Title>{title}</Sheet.Title>
		</Sheet.Header>
		<!-- The section keeps its keys from the page (Escape included), so the sheet takes Escape on the way in. -->
		<div class="lp-try-body" role="presentation" onkeydowncapture={(e) => e.key === 'Escape' && (open = false)}>
			<Section />
		</div>
	</Sheet.Content>
</Sheet.Root>

<style>
	/* The part at the size its box has on the page, or the sheet's room if that's less; it fills a taller sheet. */
	.lp-try-body {
		display: flex;
		flex: 1 0 auto;
		height: min(480px, 70dvh);
		overflow: hidden;
	}
</style>
