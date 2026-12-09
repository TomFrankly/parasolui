<!--
  One sidebar page in the main pane: its saved views over its rows, the open row as a page beside
  them, and both in the address (`#/artists/all-artists/12`). Until its collection's file is in,
  the same views draw their skeleton over an empty source.
-->
<script lang="ts">
	import { ViewHost, MemorySource } from '@parasolui/views'
	import { toaster } from './toaster'
	import { byKey, type Page } from './lib/schema'
	import { store } from './lib/data.svelte'

	let { page, onmenu }: { page: Page; onmenu?: () => void } = $props()

	const views = $derived(store.views[page.slug])
	const address = $derived(store.addresses[page.slug])
	const source = $derived(store.pages[page.slug])
	/** Stands in until the file is in: no rows, the collection's own fields. */
	const waiting = $derived(new MemorySource(byKey.get(page.collection)!.fields, []))
	let host = $state<ReturnType<typeof ViewHost>>()

	/** Puts the keys in the view. */
	export function focus() {
		host?.focus()
	}
</script>

<div class="flex min-h-0 min-w-0 flex-1 flex-col" data-page={page.slug}>
	<ViewHost bind:this={host} viewMin={240} pageWidth={{ max: 4000 }} source={source ?? waiting} loading={!source} view={views.view} {views} address={address.address} {onmenu} {toaster} />
</div>
