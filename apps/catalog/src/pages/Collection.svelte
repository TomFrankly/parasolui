<!--
  The Collection example: data views over read-only data (museum.svelte.ts). Nothing can be typed,
  added, moved or deleted; rows open as pages, and their menu offers actions instead: Add to
  Favorites or Remove from Favorites, Copy link.
-->
<script lang="ts">
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { EmptyState } from '@parasolui/ui/desktop'
	import ViewHost from '@parasolui/views/ViewHost.svelte'
	import type { RowMenuFor } from '@parasolui/views/view-model'
	import { collection } from '../museum.svelte'
	import { ui } from '../ui.svelte'
	import { toaster } from '../toaster'

	let { onmenu }: { onmenu?: () => void } = $props()

	collection.load()
	const views = collection.views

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
	$effect(() => {
		if (!host || !ui.focusView) return
		ui.focusView = false
		host.focus()
	})

	const what = (rows: string[]) => (rows.length === 1 ? collection.name(rows[0]) : `${rows.length} artworks`)

	function favorite(rows: string[], on: boolean) {
		collection.setFavorite(rows, on)
		toaster.show({ title: on ? `Added ${what(rows)} to Favorites` : `Removed ${what(rows)} from Favorites`, action: { label: 'Undo', onClick: () => collection.setFavorite(rows, !on) } })
	}

	function copyLink(row: string) {
		navigator.clipboard?.writeText(collection.link(row)).then(
			() => toaster.success('Copied link'),
			() => toaster.show({ title: 'Couldn’t copy the link' }),
		)
	}
</script>

{#snippet menu(m: RowMenuFor)}
	{@const saved = m.rows.filter(collection.isFavorite)}
	{#if saved.length < m.rows.length}
		<DropdownMenu.Item onSelect={() => favorite(m.rows.filter((r) => !collection.isFavorite(r)), true)}><ParasolIcon name="lucide:heart" />Add to Favorites</DropdownMenu.Item>
	{/if}
	{#if saved.length}
		<DropdownMenu.Item onSelect={() => favorite(saved, false)}><ParasolIcon name="lucide:undo-2" />Remove from Favorites</DropdownMenu.Item>
	{/if}
	{#if m.rows.length === 1}
		<DropdownMenu.Item onSelect={() => copyLink(m.row)}><ParasolIcon name="lucide:link" />Copy link</DropdownMenu.Item>
	{/if}
{/snippet}

<div class="main">
	{#if collection.source}
		<div class="host">
			<ViewHost bind:this={host} viewMin={240} pageWidth={{ max: 4000 }} source={collection.source} view={views.view} {views} {onmenu} address={() => `#/collection/${views.current}`} bind:paneOpen={ui.viewPane} {toaster} {menu} />
		</div>
	{:else if collection.status === 'missing'}
		<EmptyState icon="lucide:database" title="The museum data isn’t on this computer" description="Run apps/catalog/scripts/museum/fetch.mjs, then build-media.mjs and build-data.mjs beside it: they put The Met’s open-access works in apps/catalog/.data/museum. MUSEUM_DIR points the dev server at another copy." />
	{/if}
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
