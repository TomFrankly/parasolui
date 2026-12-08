<!--
  The design rules as a data view (@parasolui/views) over a read-only source: the trial of a catalog
  list drawn by the views. Sort, filter, group and the four layouts come from the view; an
  opened rule shows the catalog's own entry page beside it.
-->
<script lang="ts">
	import ViewHost from '@parasolui/views/ViewHost.svelte'
	import { formatOf } from '@parasolui/ui/desktop'
	import { byId } from '../catalog'
	import { rulesSource, rulesView } from '../rules-view.svelte'
	import { ui } from '../ui.svelte'
	import EntryDetail from './EntryDetail.svelte'

	/** The open rule is the window's selected entry, so its address and the links between entries keep working. */
	const isRule = (id: string | null) => !!id && byId.get(id)?.kind === 'rule'
</script>

<div class="host">
	<ViewHost
		source={rulesSource}
		view={rulesView.view}
		paneId="catalog-rule"
		viewMin={240}
		pageWidth={{ max: 4000 }}
		bind:opened={
			() => (isRule(ui.selected) && ui.entryOpen !== false ? ui.selected : null),
			(id) => {
				if (id) ui.selected = id
				ui.entryOpen = !!id
			}
		}
	>
		{#snippet page(p)}
			{@const entry = byId.get(p.id)}
			{#if entry}
				<EntryDetail {entry} position={p.index >= 0 ? formatOf(p.index + 1, p.count) : undefined} onprev={p.prev} onnext={p.next} onback={p.as === 'page' ? p.close : undefined} onclose={p.as === 'side' ? p.close : undefined} backLabel="Rules" />
			{/if}
		{/snippet}
	</ViewHost>
</div>

<style>
	.host {
		height: 100%;
		min-width: 0;
		min-height: 0;
		background: var(--parasol-pane-fill, var(--background));
	}
</style>
