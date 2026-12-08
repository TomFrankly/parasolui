<!--
  A layout whose code loads the first time it's drawn (layouts.ts): nothing while it loads (one
  fetch, usually started earlier by ViewHost or a switcher's hover), then the layout itself. A
  layout that has loaded draws at once.
-->
<script lang="ts">
	import type { Layout } from '../layouts'
	import type { ViewModel } from '../view-model.svelte'

	let { layout, vm }: { layout: Layout; vm: ViewModel } = $props()

	const Drawn = $derived(layout.loaded())
	$effect.pre(() => {
		if (!Drawn) layout.preload()
	})
</script>

{#if Drawn}<Drawn {vm} />{/if}
