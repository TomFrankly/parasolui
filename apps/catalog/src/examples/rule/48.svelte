<!--
  Rule 48: a list beside its detail, where each message takes a moment to load. One side starts
  with nothing selected and says "Loading" in an EmptyState; the other selects the first row
  (ListPane autoSelect) and shows DetailPanel's own skeleton while the message is on its way.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { DetailPanel, DetailSection, EmptyState, ListHeader, ListPane, ListRow, MasterDetail, Prose } from '@parasolui/ui/desktop'
	import Compare from '../../example/Compare.svelte'

	type Mail = { id: string; from: string; subject: string; date: string; body: string }
	const MAIL: Mail[] = [
		{ id: 'a', from: 'Ada', subject: 'Quarterly plan', date: 'Mar 4', body: 'The plan for next quarter is attached.' },
		{ id: 'b', from: 'Grace', subject: 'Offsite notes', date: 'Mar 3', body: 'Notes from both days, with the open questions.' },
		{ id: 'c', from: 'Linus', subject: 'Hiring loop', date: 'Mar 1', body: 'Three people are free to interview on Thursday.' },
		{ id: 'd', from: 'Mary', subject: 'Launch post', date: 'Feb 27', body: 'A first draft of the post. It needs a title.' },
	]
	const LOAD_MS = 900

	type Side = { selected: string | null; loaded: string | null; size: number }
	const bare = $state<Side>({ selected: null, loaded: null, size: 124 })
	const kept = $state<Side>({ selected: null, loaded: null, size: 124 })

	/** The selected message arrives a moment after it is picked. */
	function load(side: Side) {
		$effect(() => {
			const id = side.selected
			if (id === null) return
			const timer = setTimeout(() => (side.loaded = id), LOAD_MS)
			return () => clearTimeout(timer)
		})
	}
	load(bare)
	load(kept)

	function reset() {
		for (const side of [bare, kept]) {
			side.loaded = null
			side.selected = null
		}
	}
</script>

{#snippet split(side: Side, keep: boolean)}
	{@const at = MAIL.findIndex((m) => m.id === side.selected)}
	{@const mail = at < 0 ? undefined : MAIL[at]}
	{@const onprev = at > 0 ? () => (side.selected = MAIL[at - 1].id) : undefined}
	{@const onnext = at >= 0 && at < MAIL.length - 1 ? () => (side.selected = MAIL[at + 1].id) : undefined}
	{@const loading = side.selected !== null && side.loaded !== side.selected}
	<MasterDetail bind:size={side.size} defaultSize={124} min={96} max={180} endMin={96} stackBelow={0} label="List width">
		{#snippet list()}
			<ListHeader title="Inbox" count={String(MAIL.length)} />
			<ListPane items={MAIL} key={(m) => m.id} bind:selected={side.selected} autoSelect={keep} rowHeight="var(--parasol-row-h)" label="Messages">
				{#snippet row(m)}<ListRow title={m.from} />{/snippet}
			</ListPane>
		{/snippet}
		{#snippet detail()}
			{#if keep}
				<DetailPanel compact title={mail?.subject ?? ''} subtitle={mail?.from} loading={loading || !mail} {onprev} {onnext}>
					<DetailSection title={mail?.date ?? ''}><Prose>{mail?.body}</Prose></DetailSection>
				</DetailPanel>
			{:else if !mail}
				<EmptyState icon="lucide:mail" title="No message selected" />
			{:else if loading}
				<EmptyState icon="lucide:loader" title="Loading" />
			{:else}
				<DetailPanel compact title={mail.subject} subtitle={mail.from} {onprev} {onnext}>
					<DetailSection title={mail.date}><Prose>{mail.body}</Prose></DetailSection>
				</DetailPanel>
			{/if}
		{/snippet}
	</MasterDetail>
{/snippet}

<div class="wrap">
	<Compare dontNote="The page opens with a full list and an empty pane. Click a row: the pane swaps to a centered “Loading”, then to the message, so its layout changes twice." okNote="The first row is selected on load, so the detail is never empty. Click another row: the pane keeps its bar and place, and shows its skeleton until the message arrives.">
		{#snippet dont()}<div class="scene h-56">{@render split(bare, false)}</div>{/snippet}
		{#snippet ok()}<div class="scene h-56">{@render split(kept, true)}</div>{/snippet}
	</Compare>
	<div><Button size="sm" variant="secondary" onclick={reset}>Open the page again</Button></div>
</div>

<style>
	.wrap {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
	}
	.scene {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border-radius: var(--parasol-radius-6);
		box-shadow: 0 0 0 1px var(--border);
	}
</style>
