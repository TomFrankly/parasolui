<!--
  The data views (@parasolui/views): the view picked in the sidebar, over the kit's feature list. The
  view's own toolbar is the page's header; on a phone its first button opens the sidebar (`onmenu`).
-->
<script lang="ts">
	import { ViewHost } from '@parasolui/views'
	import type { SavedViews } from '@parasolui/views'
	import { QUICK_LOOK, quickLookData, views } from '../views.svelte'
	import { ui } from '../ui.svelte'
	import { toaster } from '../toaster'

	let { onmenu }: { onmenu?: () => void } = $props()

	// The toolbar's tabs are the sidebar's saved views (design rule 100).
	const saved: SavedViews = {
		get all() {
			return views.all
		},
		select: (id) => (views.current = id),
		add: (kind) => views.add(kind),
		duplicate: (v) => views.duplicate(v),
		duplicateAs: (v, kind) => views.duplicateAs(v, kind),
		remove: (v) => views.remove(v),
		restore: (v, at) => views.restore(v, at),
	}

	// The open row lives in the address (`#/views/<view>/<row>`); `/` focuses the view's search and
	// ⌘\ hides the side pane without closing the row (ui.svelte.ts's actions).
	let host = $state<ReturnType<typeof ViewHost>>()
	$effect(() => {
		const h = host
		if (!h) return
		const search = () => h.focusSearch()
		ui.viewSearch = search
		return () => {
			if (ui.viewSearch === search) ui.viewSearch = null
		}
	})
	// Going to a view from the sidebar puts focus in it, so ↑ ↓ ↵ work there, not in the sidebar.
	$effect(() => {
		if (!host || !ui.focusView) return
		ui.focusView = false
		host.focus()
	})
</script>

<div class="main">
	<div class="host">
		{#key views.source}<ViewHost bind:this={host} viewMin={240} pageWidth={{ max: 4000 }} source={views.source} view={views.view} views={saved} exportCSV importCSV {onmenu} address={() => `#/views/${views.current}`} bind:paneOpen={ui.viewPane} rowIn={views.view.name === QUICK_LOOK ? 'modal' : 'pane'} rowData={views.view.name === QUICK_LOOK ? quickLookData : undefined} {toaster} />{/key}
	</div>
</div>

<style>
	.main {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-width: 0;
		min-height: 0;
		background: var(--background);
	}
	.host {
		flex: 1;
		min-height: 0;
	}
</style>
