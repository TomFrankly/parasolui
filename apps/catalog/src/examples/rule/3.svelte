<!--
  Rule 3, with kit Cards standing in for an app's data item cards: two kinds of item, and
  whether both get the same collapse behaviour. The real cards collapse past 252px; these use a
  smaller limit so the example fits its pane.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@parasolui/ui/card'
	import Compare from '../../example/Compare.svelte'

	type Kind = { id: string; name: string; lines: string[] }
	const KINDS: Kind[] = [
		{
			id: 'article',
			name: 'Article',
			lines: ['Spacing does most of the work in a layout.', 'Things that sit close read as one group.', 'The outside of a thing is roomier than its inside.', 'So raise the outer levels first.'],
		},
		{
			id: 'thread',
			name: 'X thread',
			lines: ['1/ A thread on list panes.', '2/ Give the pane one box edge.', '3/ Then one content edge inside it.', '4/ The scrollbar gets its own gutter.'],
		},
	]
	let open = $state<Record<string, boolean>>({})
</script>

{#snippet item(side: string, kind: Kind, collapses: boolean)}
	{@const key = `${side}-${kind.id}`}
	{@const collapsed = collapses && !open[key]}
	<Card size="sm">
		<CardHeader>
			<CardTitle>{kind.name}</CardTitle>
			{#if collapses}
				<CardAction>
					<Button variant="ghost" size="sm" aria-expanded={!collapsed} onclick={() => (open[key] = !open[key])}>{collapsed ? 'Expand' : 'Collapse'}</Button>
				</CardAction>
			{/if}
		</CardHeader>
		<CardContent>
			<div class={['body', collapsed && 'max-h-12 overflow-hidden']} data-collapsed={collapsed || undefined}>
				{#each kind.lines as line (line)}<div class="leading-snug">{line}</div>{/each}
			</div>
		</CardContent>
	</Card>
{/snippet}

<Compare
	dontNote="The article collapses behind a fade and has Expand. The thread card was added later without it: it runs to its full height and has no button."
	okNote="Both kinds collapse at the same height, behind the same fade, with the same Expand and Collapse button. Try it on each."
>
	{#snippet dont()}
		<div class="stack">
			{@render item('dont', KINDS[0], true)}
			{@render item('dont', KINDS[1], false)}
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="stack">
			{#each KINDS as kind (kind.id)}{@render item('ok', kind, true)}{/each}
		</div>
	{/snippet}
</Compare>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
	.body {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		font-size: var(--parasol-type-body);
	}
	/* The fade over the cut-off end of a collapsed card. */
	.body[data-collapsed]::after {
		content: '';
		position: absolute;
		inset: auto 0 0 0;
		height: var(--parasol-space-4);
		background: linear-gradient(to bottom, color-mix(in oklab, var(--card) 0%, transparent), var(--card));
		pointer-events: none;
	}
</style>
