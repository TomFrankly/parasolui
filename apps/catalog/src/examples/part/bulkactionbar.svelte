<!--
  A narrow list of notes with several selected, and the bar for them at the pane's foot: under the
  rows, never over one. ⇧-click takes in the rows between, ⌘-click adds one, ⇧↑ ⇧↓ and ⌘A work from
  the keys, and Esc lets go. Drag the frame's edge: the labels go first, then the icons are all there is.
-->
<script lang="ts">
	import { BarButton, ListHeader, ListPane, ListRow, BulkActionBar } from '@parasolui/ui/desktop'

	type Note = { id: string; title: string; text: string; date: string; pinned?: boolean }
	const TITLES = ['Trip to the coast', 'Reading list', 'Garden plan', 'Meeting notes', 'Birthday ideas', 'Bread recipe', 'Paint colors', 'Bike repairs']
	let notes = $state<Note[]>(TITLES.map((title, i) => ({ id: `n${i}`, title, text: 'The first line of the note', date: `Dec ${20 - i}` })))
	let selected = $state<string | null>('n1')
	let picked = $state<string[]>(['n1', 'n2', 'n4'])
	let list = $state<ListPane<Note> | null>(null)

	const remove = () => (notes = notes.filter((n) => !picked.includes(n.id)))
	const pin = () => {
		for (const n of notes) if (picked.includes(n.id)) n.pinned = !n.pinned
	}
</script>

<div class="frame" data-testid="bulkactionbar-host">
	<ListHeader title="Notes" count={String(notes.length)} />
	<!-- #region pane -->
	<ListPane bind:this={list} items={notes} key={(n) => n.id} bind:selected multiple bind:picked label="Notes">
		{#snippet row(n)}<ListRow title={n.pinned ? `${n.title} (pinned)` : n.title} meta={n.date}>{#snippet sub()}{n.text}{/snippet}</ListRow>{/snippet}
	</ListPane>
	{#if picked.length > 1}
		<BulkActionBar count={picked.length} all={notes.length} label="Selected notes" selectAllTip="Select every note" onclear={() => (picked = [])} onselectall={() => list?.selectAll()}>
			{#snippet actions()}
				<BarButton icon="lucide:pin" label="Pin" onclick={pin} />
				<BarButton icon="lucide:trash-2" label="Delete {picked.length} notes" short="Delete" onclick={remove} />
			{/snippet}
		</BulkActionBar>
	{/if}
	<!-- #endregion -->
</div>

<style>
	.frame {
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		width: calc(var(--parasol-space-10) * 10);
		min-width: calc(var(--parasol-space-10) * 6);
		max-width: 100%;
		height: calc(var(--parasol-space-10) * 9);
		overflow: hidden;
		resize: horizontal;
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
</style>
