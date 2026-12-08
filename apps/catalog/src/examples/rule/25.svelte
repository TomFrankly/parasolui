<!--
  Rule 25: a search, a Sort button and a list, twice. Tab to Sort and press ↵. On one side a
  document-level handler takes the key for the list whatever has focus; on the other the kit's
  ListSearch and ListPane take keys only from the field and the list, so the button keeps its ↵.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { ListPane, ListRow, ListSearch } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'

	const FILES = ['Budget', 'Hiring plan', 'Offsite notes', 'Roadmap', 'Team photo']

	type Side = { query: string; picked: string | null; reversed: boolean; opened: string }
	const greedy = $state<Side>({ query: '', picked: 'Budget', reversed: false, opened: '' })
	const scoped = $state<Side>({ query: '', picked: 'Budget', reversed: false, opened: '' })

	function rows(side: Side) {
		const found = FILES.filter((file) => file.toLowerCase().includes(side.query.trim().toLowerCase()))
		return side.reversed ? found.reverse() : found
	}

	const sides = { greedy, scoped }
	const panes = $state<Record<keyof typeof sides, ListPane<string> | null>>({ greedy: null, scoped: null })
	let greedyBox = $state<HTMLElement | null>(null)

	// The don't: a list that listens on the document and never asks where focus is. Every ↵ and
	// arrow pressed inside its box goes to the list, also when a button has the focus.
	$effect(() => {
		const onkeydown = (event: KeyboardEvent) => {
			if (!(event.target instanceof Node) || !greedyBox?.contains(event.target)) return
			if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(event.key)) return
			event.stopPropagation()
			panes.greedy?.keydown(event)
			event.preventDefault()
		}
		document.addEventListener('keydown', onkeydown, true)
		return () => document.removeEventListener('keydown', onkeydown, true)
	})
</script>

{#snippet column(which: keyof typeof sides)}
	{@const side = sides[which]}
	{@const listId = `r25-${which}`}
	{@const shown = rows(side)}
	<div class="bar">
		<div class="search">
			<ListSearch bind:value={sides[which].query} placeholder="Search files" {listId} activeIndex={side.picked === null ? -1 : shown.indexOf(side.picked)} list={panes[which]} shortcut={null} />
		</div>
		<Button size="sm" variant="secondary" onclick={() => (side.reversed = !side.reversed)}>
			<ParasolIcon name="lucide:arrow-up-down" class="size-4" />{side.reversed ? 'Z to A' : 'A to Z'}
		</Button>
	</div>
	<ListPane bind:this={panes[which]} items={shown} key={(file) => file} bind:selected={sides[which].picked} rowHeight="2rem" label="Files" {listId} query={side.query} onopen={(file) => (side.opened = file)}>
		{#snippet row(file)}<ListRow title={file} />{/snippet}
		{#snippet empty()}<span class="none">No file matches.</span>{/snippet}
	</ListPane>
	<span class="opened" aria-live="polite">{side.opened ? `Opened ${side.opened}` : 'Nothing opened yet'}</span>
{/snippet}

<Compare
	dontNote="Tab to the sort button and press ↵. The order doesn’t change: the list took the key and opened its highlighted file instead."
	okNote="Tab to the sort button and press ↵: the order flips, nothing opens. Back in the search field, ↑ ↓ move the highlight and ↵ opens that file."
>
	{#snippet dont()}
		<div class="pane h-56" bind:this={greedyBox}>{@render column('greedy')}</div>
	{/snippet}
	{#snippet ok()}
		<div class="pane h-56">{@render column('scoped')}</div>
	{/snippet}
</Compare>

<style>
	.pane {
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.bar {
		display: flex;
		flex: none;
		align-items: center;
		padding-inline-end: var(--parasol-list-edge);
	}
	.search {
		flex: 1;
		min-width: 0;
	}
	.opened,
	.none {
		flex: none;
		padding: var(--parasol-space-1) var(--parasol-list-edge);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
