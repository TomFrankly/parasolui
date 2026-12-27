<!--
  Rule 37: a hand-built list pane whose title, search field and rows each start at their own x,
  beside the kit's ListHeader, ListSearch and ListPane, which share one box edge and one content edge.
-->
<script lang="ts">
	import { EmptyState, ListHeader, ListPane, ListRow, ListSearch } from '@parasolui/ui/desktop'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Input } from '@parasolui/ui/input'
	import Compare from '../../example/Compare.svelte'
	import { press } from '../../press'

	type Mail = { id: string; from: string; date: string }
	const MAIL: Mail[] = [
		{ id: 'a', from: 'Ada Osei', date: 'Mar 4' },
		{ id: 'b', from: 'Ben Ruiz', date: 'Mar 4' },
		{ id: 'c', from: 'Chloe Tan', date: 'Mar 3' },
		{ id: 'd', from: 'Dev Patel', date: 'Mar 3' },
		{ id: 'e', from: 'Elif Kaya', date: 'Mar 2' },
		{ id: 'f', from: 'Finn Berg', date: 'Mar 1' },
		{ id: 'g', from: 'Gia Moreau', date: 'Feb 28' },
		{ id: 'h', from: 'Hugo Lind', date: 'Feb 27' },
		{ id: 'i', from: 'Ines Costa', date: 'Feb 26' },
	]
	const LIST_ID = 'rule-37-mail'
	const match = (text: string) => MAIL.filter((m) => m.from.toLowerCase().includes(text.trim().toLowerCase()))

	let query = $state('')
	let selected = $state<string | null>('b')
	let pane = $state<ListPane<Mail> | null>(null)
	const shown = $derived(match(query))
	const index = $derived(shown.findIndex((m) => m.id === selected))

	let slopQuery = $state('')
	let slopPicked = $state('b')
	const slopShown = $derived(match(slopQuery))
</script>

<Compare
	dontNote="Three left edges: the title, the search field and the row highlight each start at a different x. The highlight is wider than the field and runs into the scrollbar."
	okNote="Click a row. Its highlight and the search field share both edges, the title, the search icon and the row icons share one x, and the thumb keeps its own gutter."
>
	{#snippet dont()}
		<div class="pane h-72">
			<div class="slop-title font-semibold">Inbox</div>
			<div class="slop-search"><Input bind:value={slopQuery} placeholder="Search mail by sender" aria-label="Search mail by sender, uneven pane" /></div>
			<div class="slop-list" role="listbox" aria-label="Messages, uneven edges">
				{#each slopShown as mail (mail.id)}
					<div class="slop-row parasol-focus-inset" role="option" tabindex="0" aria-selected={mail.id === slopPicked} {@attach press(() => (slopPicked = mail.id))}>
						<ParasolIcon name="lucide:mail" class="size-4" />
						<span class="slop-from font-medium">{mail.from}</span>
						<span class="slop-date">{mail.date}</span>
					</div>
				{/each}
			</div>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="pane h-72">
			<ListHeader title="Inbox" count={String(shown.length)} />
			<ListSearch bind:value={query} list={pane} listId={LIST_ID} activeIndex={index} placeholder="Search mail by sender" shortcut={null} />
			<ListPane bind:this={pane} items={shown} key={(m) => m.id} bind:selected label="Messages" listId={LIST_ID} rowHeight="2.25rem" {query}>
				{#snippet row(mail)}
					<ListRow title={mail.from} meta={mail.date}>
						{#snippet leading()}<ParasolIcon name="lucide:mail" class="size-4" />{/snippet}
					</ListRow>
				{/snippet}
				{#snippet empty()}<EmptyState title="No mail from that sender" />{/snippet}
			</ListPane>
		</div>
	{/snippet}
</Compare>

<style>
	.pane {
		display: flex;
		flex-direction: column;
		min-width: 0;
		overflow: hidden;
		border-radius: var(--parasol-radius-8);
		background: var(--card);
		color: var(--card-foreground);
		font-size: var(--parasol-type-body);
	}
	/* Broken on purpose: the title, the field and the rows each bring their own side padding. */
	.slop-title {
		padding: var(--parasol-space-3) var(--parasol-space-3) var(--parasol-space-2);
		font-size: var(--parasol-type-title);
		color: var(--foreground-strong);
	}
	.slop-search {
		padding: 0 var(--parasol-space-4) var(--parasol-space-2) var(--parasol-space-2);
	}
	.slop-list {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: none;
		padding-inline-start: var(--parasol-space-1);
	}
	.slop-row {
		display: flex;
		align-items: center;
		flex: none;
		gap: var(--parasol-space-2);
		height: var(--parasol-control-h-md);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		cursor: pointer;
		&:hover:not([aria-selected='true']) {
			background: var(--parasol-tint-hover);
		}
		&[aria-selected='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
	.slop-from {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.slop-date {
		flex: none;
		font-size: var(--parasol-type-caption);
		color: var(--subtle-foreground);
	}
</style>
