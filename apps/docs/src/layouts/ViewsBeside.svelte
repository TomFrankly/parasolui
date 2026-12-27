<!--
  Data views as the list side: the views' own toolbar, tabs and layouts, with the open note's page
  filling the main area, and its properties in a pane that starts shut.
-->
<script lang="ts">
	import { BarButton, MasterDetail, SidePane } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { PageProperties, ViewHost, persistedViews } from '@parasolui/views'
	import { makeView } from '@parasolui/views/core'
	import NotePage from './NotePage.svelte'
	import Shell from './Shell.svelte'
	import { inFolder, source } from './notes'

	let page = $state('all')
	const views = persistedViews('notebook:beside', () => source.fields, () => [
		makeView(source.fields, { name: 'List', kind: 'list' }),
		makeView(source.fields, { name: 'Table' }),
		makeView(source.fields, { name: 'Gallery', kind: 'gallery' }),
	])
	// #region state
	let opened = $state<string | null>(source.rows[0])
	let open = $state(false)
	let stacked = $state(false)
	let size = $state(360)
	let details = $state(false)
	let host = $state<ReturnType<typeof ViewHost>>()
	// #endregion
	// The sidebar's folder: the rows the view starts from, under the person's own filters.
	$effect(() => {
		views.view.scope = inFolder(page)
	})
</script>

<Shell bind:page>
	<!-- #region panes -->
	<MasterDetail bind:open bind:stacked bind:size min={280} max={640} label="List width">
		{#snippet list()}
			<ViewHost bind:this={host} {source} view={views.view} {views} rowIn="app" open="row" bind:opened onopen={() => (open = true)} beside />
		{/snippet}
		{#snippet detail()}
			{#if opened}
				<div class="relative flex min-h-0 min-w-0 flex-1">
					<div class="flex min-h-0 min-w-0 flex-1 flex-col"><NotePage id={opened} {bar} /></div>
					<SidePane bind:open={details} defaultSize={280} min={240} max={400} room={360} label="Properties width">
						{#snippet children({ floating })}{@render properties(floating)}{/snippet}
					</SidePane>
				</div>
			{/if}
		{/snippet}
	</MasterDetail>
	<!-- #endregion -->
</Shell>

<!-- #region properties -->
{#snippet properties(floating: boolean)}
	{@const vm = host?.model()}
	<aside class="p-3" aria-label="Properties">
		{#if vm && opened}<PageProperties {vm} id={opened} fields={source.fields.filter((f) => !f.primary)} />{/if}
		{#if floating}<Button variant="ghost" size="sm" onclick={() => (details = false)}>Close</Button>{/if}
	</aside>
{/snippet}
<!-- #endregion -->

{#snippet bar()}
	{#if stacked}
		<Button variant="ghost" size="sm" onclick={() => (open = false)}><ParasolIcon name="lucide:chevron-left" />Notes</Button>
	{/if}
	<span class="flex-1"></span>
	<BarButton icon="lucide:panel-right" label="Properties" labels="hide" aria-pressed={details} data-parasol-pane-toggle onclick={() => (details = !details)} />
{/snippet}
