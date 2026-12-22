<!-- The sidebar, a list, and the open note's page beside it. -->
<script lang="ts">
	import { ListHeader, ListPane, ListRow, MasterDetail, PrevNext } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { persisted } from '@parasolui/ui/persisted'
	import NotePage from './NotePage.svelte'
	import Shell from './Shell.svelte'
	import { FIELDS, source } from './notes'

	let page = $state('all')
	const value = (id: string, field: string) => String(source.cell(id, field).value ?? '')
	const notes = $derived(source.rows.filter((id) => page === 'all' || value(id, 'topic') === page))
	const topic = (id: string) => FIELDS[1].options?.find((o) => o.id === value(id, 'topic'))?.label
	// #region state
	let selected = $state<string | null>(null)
	let open = $state(false)
	let stacked = $state(false)
	const listWidth = persisted('notebook-list', 300)
	const at = $derived(notes.indexOf(selected ?? ''))
	// #endregion
</script>

<Shell bind:page>
	<!-- #region panes -->
	<MasterDetail bind:open bind:stacked bind:size={listWidth.current} defaultSize={300} min={240} label="List width">
		{#snippet list()}
			<ListHeader title="Notes" count={String(notes.length)} sidebarToggle />
			<ListPane items={notes} key={(id) => id} bind:selected label="Notes" autoSelect={!stacked} onopen={() => (open = true)}>
				{#snippet row(id)}
					<ListRow title={value(id, 'title')} meta={topic(id)} />
				{/snippet}
			</ListPane>
		{/snippet}
		{#snippet detail()}
			{#if selected}<NotePage id={selected} {bar} />{/if}
		{/snippet}
	</MasterDetail>
	<!-- #endregion -->
</Shell>

<!-- #region bar -->
{#snippet bar()}
	{#if stacked}
		<Button variant="ghost" size="sm" onclick={() => (open = false)}><ParasolIcon name="lucide:chevron-left" />Notes</Button>
	{/if}
	<PrevNext onprev={at > 0 ? () => (selected = notes[at - 1]) : undefined} onnext={at < notes.length - 1 ? () => (selected = notes[at + 1]) : undefined} />
{/snippet}
<!-- #endregion -->
