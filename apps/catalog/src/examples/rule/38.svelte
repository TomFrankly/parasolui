<!--
  Rule 38: the same list and detail twice. One has a bar across both panes that only talks about
  the list; the other gives each pane its own bar (ListHeader, DetailPanel's), the same height.
-->
<script lang="ts">
	import { DetailPanel, ListHeader, ListPane, ListRow, MasterDetail, PageHeader, Prose } from '@parasolui/ui/desktop'
	import Compare from '../../example/Compare.svelte'

	type Mail = { id: string; from: string; subject: string; body: string }
	const MAIL: Mail[] = [
		{ id: 'a', from: 'Ada', subject: 'Quarterly plan', body: 'The plan for next quarter is attached. Tell me what is missing.' },
		{ id: 'b', from: 'Grace', subject: 'Offsite notes', body: 'Notes from both days, with the open questions at the end.' },
		{ id: 'c', from: 'Linus', subject: 'Hiring loop', body: 'Three people are free to interview on Thursday.' },
		{ id: 'd', from: 'Mary', subject: 'Launch post', body: 'A first draft of the post. It still needs a title.' },
	]

	type Side = { selected: string | null; size: number }
	const across = $state<Side>({ selected: 'a', size: 124 })
	const own = $state<Side>({ selected: 'a', size: 124 })
</script>

{#snippet split(side: Side, header: boolean)}
	{@const at = MAIL.findIndex((m) => m.id === side.selected)}
	{@const mail = MAIL[at]}
	<MasterDetail bind:size={side.size} defaultSize={124} min={96} max={180} endMin={96} stackBelow={0} label="List width">
		{#snippet list()}
			{#if header}<ListHeader title="Inbox" count={String(MAIL.length)} />{/if}
			<ListPane items={MAIL} key={(m) => m.id} bind:selected={side.selected} autoSelect rowHeight="var(--parasol-row-h)" label="Messages">
				{#snippet row(m)}<ListRow title={m.from} />{/snippet}
			</ListPane>
		{/snippet}
		{#snippet detail()}
			<DetailPanel
				compact
				title={mail?.subject ?? ''}
				onprev={at > 0 ? () => (side.selected = MAIL[at - 1].id) : undefined}
				onnext={at >= 0 && at < MAIL.length - 1 ? () => (side.selected = MAIL[at + 1].id) : undefined}
			>
				<Prose>{mail?.body}</Prose>
			</DetailPanel>
		{/snippet}
	</MasterDetail>
{/snippet}

<Compare dontNote="The top bar holds the list’s name and count, and runs over the detail too. The detail’s own ‹ › bar starts one row lower, so the message has less room." okNote="The list’s header sits over the list only. The detail’s bar is the same height, so the two bottom lines meet, and the message starts a row higher. Drag the divider: each bar follows its pane.">
	{#snippet dont()}
		<div class="scene h-52">
			<PageHeader compact level={2} title="Inbox">
				{#snippet meta()}<span class="count">{MAIL.length}</span>{/snippet}
			</PageHeader>
			{@render split(across, false)}
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="scene h-52">{@render split(own, true)}</div>
	{/snippet}
</Compare>

<style>
	.scene {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border-radius: var(--parasol-radius-6);
		box-shadow: 0 0 0 1px var(--border);
	}
	.count {
		font-size: var(--parasol-type-caption);
		color: var(--subtle-foreground);
	}
</style>
