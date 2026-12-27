<!-- The three panes with a fourth at the end: the open note's properties, in a pane that hides and shows. -->
<script lang="ts">
	import { BarButton, DetailFields, ListHeader, ListPane, ListRow, MasterDetail, SidePane } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { formatValue } from '@parasolui/views/core'
	import NotePage from './NotePage.svelte'
	import Shell from './Shell.svelte'
	import { FIELDS, source } from './notes'

	let page = $state('all')
	const value = (id: string, field: string) => String(source.cell(id, field).value ?? '')
	const notes = $derived(source.rows.filter((id) => page === 'all' || value(id, 'topic') === page))
	const topic = (id: string) => FIELDS[1].options?.find((o) => o.id === value(id, 'topic'))?.label
	let selected = $state<string | null>(null)
	let open = $state(false)
	let stacked = $state(false)
	let size = $state(300)
	// #region state
	let details = $state<boolean>()
	// #endregion
</script>

<Shell bind:page>
	<MasterDetail bind:open bind:stacked bind:size defaultSize={300} min={240} label="List width">
		{#snippet list()}
			<ListHeader title="Notes" count={String(notes.length)} sidebarToggle />
			<ListPane items={notes} key={(id) => id} bind:selected label="Notes" autoSelect={!stacked} onopen={() => (open = true)}>
				{#snippet row(id)}
					<ListRow title={value(id, 'title')} meta={topic(id)} />
				{/snippet}
			</ListPane>
		{/snippet}
		<!-- #region detail -->
		{#snippet detail()}
			{#if selected}
				<div class="relative flex min-h-0 min-w-0 flex-1">
					<div class="flex min-h-0 min-w-0 flex-1 flex-col"><NotePage id={selected} {bar} /></div>
					<SidePane id="notebook-details" bind:open={details} defaultSize={280} min={240} max={400} room={400} label="Details width">
						{#snippet children({ floating })}
							<aside class="p-3" aria-label="Details">
								<DetailFields fields={[{ label: 'Topic', value: topic(selected!) }, { label: 'Updated', value: formatValue(value(selected!, 'updated'), FIELDS[2]) }]} />
								{#if floating}<Button variant="ghost" size="sm" onclick={() => (details = false)}>Close</Button>{/if}
							</aside>
						{/snippet}
					</SidePane>
				</div>
			{/if}
		{/snippet}
		<!-- #endregion -->
	</MasterDetail>
</Shell>

<!-- #region bar -->
{#snippet bar()}
	{#if stacked}
		<Button variant="ghost" size="sm" onclick={() => (open = false)}><ParasolIcon name="lucide:chevron-left" />Notes</Button>
	{/if}
	<span class="flex-1"></span>
	<BarButton icon="lucide:panel-right" label="Details" labels="hide" aria-pressed={!!details} data-parasol-pane-toggle onclick={() => (details = !details)} />
{/snippet}
<!-- #endregion -->
