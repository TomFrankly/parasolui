<!--
  One collection in the main pane: its saved views over its source, the open row as a page beside
  them, and both in the address (`#/artworks/gallery/123`). Until its file is in, the same views
  draw their skeleton over an empty source.
-->
<script lang="ts">
	import { ViewHost, MemorySource } from '@parasolui/views'
	import { toaster } from './toaster'
	import type { Collection } from './lib/schema'
	import { store } from './lib/data.svelte'

	let { collection, onmenu }: { collection: Collection; onmenu?: () => void } = $props()

	const views = $derived(store.views[collection.key])
	const address = $derived(store.addresses[collection.key])
	const source = $derived(store.sources[collection.key])
	/** Stands in until the file is in: no rows, the collection's own fields. */
	const waiting = $derived(new MemorySource(collection.fields, []))
	let host = $state<ReturnType<typeof ViewHost>>()

	/** Puts the keys in the view. */
	export function focus() {
		host?.focus()
	}
</script>

<div class="flex min-h-0 min-w-0 flex-1 flex-col" data-collection={collection.key}>
	<ViewHost bind:this={host} viewMin={240} pageWidth={{ max: 4000 }} source={source ?? waiting} loading={!source} view={views.view} {views} address={address.address} {onmenu} {toaster} />
</div>
