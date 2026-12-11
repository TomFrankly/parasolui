<!--
  A layout whose code loads the first time it's drawn (layouts.ts): nothing while it loads (one
  fetch, usually started earlier by ViewHost or a switcher's hover), then the layout itself. A
  layout that has loaded draws at once. Until it draws, it holds the kit's first content
  (whenFirstContent), so what loads after the rows doesn't start before them.
-->
<script lang="ts">
	import { holdFirstContent } from '@parasolui/ui/host'
	import type { Layout } from '../layouts'
	import type { ViewModel } from '../view-model.svelte'

	let { layout, vm }: { layout: Layout; vm: ViewModel } = $props()

	const Drawn = $derived(layout.loaded())
	$effect.pre(() => {
		if (!Drawn) layout.preload()
	})
	// Until it draws, the view's rows (the app's first content) are still on their way: what loads after them waits.
	$effect(() => {
		if (!Drawn) return holdFirstContent()
	})
</script>

{#if Drawn}<Drawn {vm} />{/if}
