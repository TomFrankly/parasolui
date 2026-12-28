<!--
  A layout whose code loads the first time it's drawn (layouts.ts): its skeleton while it loads (one
  fetch, usually done earlier, by ViewHost while idle or a switcher's hover), then the layout itself.
  Switching from a view on screen, the skeleton shows at once, so the page is never blank; as an app
  opens it waits the spinner's 300ms, so a quick load doesn't flash it. A
  layout that has loaded draws at once. Until it draws, it holds the kit's first content
  (whenFirstContent), so what loads after the rows doesn't start before them.
  Cards that show a page (gallery/page-preview.ts) wait for the preview's code too on the first
  draw, so no card changes size as it arrives (or until it fails: each card then says so); once
  drawn, the layout stays drawn.
-->
<script lang="ts" module>
	/** Some layout has drawn on this page: what comes next replaces a view the person was looking at. */
	let drawnOnce = false
</script>

<script lang="ts">
	import { holdFirstContent } from '@parasolui/ui/host'
	import type { Layout } from '../layouts'
	import type { ViewModel } from '../view-model.svelte'
	import { drawsPagePreview, pagePreview } from '../gallery/page-preview'
	import { useDelayedBusy } from '@parasolui/ui/delayed-busy'
	import LayoutSkeleton from './LayoutSkeleton.svelte'

	let { layout, vm }: { layout: Layout; vm: ViewModel } = $props()

	const code = $derived(layout.loaded())
	const previews = $derived(drawsPagePreview(vm.view))
	/** Set once the layout has drawn, so a view switched to page previews later keeps its cards (each shows its box until the code is in). */
	let drew = $state(false)
	const Drawn = $derived(code && (drew || !previews || pagePreview.current || pagePreview.failed) ? code : undefined)
	$effect.pre(() => {
		if (!code) layout.preload()
		if (previews && !drew) pagePreview.preload()
	})
	$effect.pre(() => {
		if (Drawn) drew = drawnOnce = true
	})
	const switched = drawnOnce
	// The skeleton is built only once it shows: a hidden one made the first rows half as slow again.
	// Its code in, the layout draws at once: nothing holds the skeleton (minVisible 0).
	const wait = useDelayedBusy(() => !Drawn, { minVisible: 0 })
	// Until it draws, the view's rows (the app's first content) are still on their way: what loads after them waits.
	$effect(() => {
		if (!Drawn) return holdFirstContent()
	})
</script>

{#if Drawn}<Drawn {vm} />{:else if switched || wait.current}<LayoutSkeleton {vm} atOnce={switched} />{/if}
