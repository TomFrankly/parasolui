<script lang="ts">
	import { ViewHost, MemorySource } from '@parasolui/views'
	import { toaster } from './toaster'
	import { byKey, type Page } from './lib/schema'
	import { store } from './lib/data.svelte'

	let { page, onmenu }: { page: Page; onmenu?: () => void } = $props()

	const views = $derived(store.views[page.slug])
	const address = $derived(store.addresses[page.slug])
	const source = $derived(store.pages[page.slug])
	const waiting = $derived(new MemorySource(byKey.get(page.collection)!.fields, []))
	// The rows are the point, so the open page may take most of the window.
	const VIEW_MIN = 240
	const PAGE_MAX = 4000
	let host = $state<ReturnType<typeof ViewHost>>()

	export function focus() {
		host?.focus()
	}
</script>

<div class="flex min-h-0 min-w-0 flex-1 flex-col" data-page={page.slug}>
	<ViewHost bind:this={host} viewMin={VIEW_MIN} pageWidth={{ max: PAGE_MAX }} source={source ?? waiting} loading={!source} view={views.view} {views} address={address.address} {onmenu} {toaster} />
</div>
