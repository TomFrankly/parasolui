<!--
  Rule 39: the same 2,000 rows in a plain {#each} and in ListPane. Each side counts the row
  elements it has in the DOM right now; scroll the ListPane and its count stays small.
-->
<script lang="ts">
	import { ListPane, ListRow } from '@parasolui/ui/desktop'
	import { formatCount } from '@parasolui/ui/text'
	import { WINDOW_FROM } from '@parasolui/ui/list'
	import type { Attachment } from 'svelte/attachments'
	import Compare from '../../example/Compare.svelte'
	import Every from './39.dont.svelte'

	const ROWS = Array.from({ length: 2000 }, (_, i) => ({ id: `n${i}`, title: `Note ${formatCount(i + 1)}`, meta: `${(i % 28) + 1} Mar` }))
	let selected = $state<string | null>(null)
	let every = $state(0)
	let windowed = $state(0)

	/** Counts the option elements under a node, and again whenever rows are added or removed. */
	function countRows(set: (n: number) => void): Attachment<HTMLElement> {
		return (node) => {
			const read = () => set(node.querySelectorAll('[role="option"]').length)
			const observer = new MutationObserver(read)
			observer.observe(node, { childList: true, subtree: true })
			read()
			return () => observer.disconnect()
		}
	}
</script>

{#snippet count(n: number)}
	<p class="count leading-snug"><strong class="font-semibold">{formatCount(n)}</strong> of {formatCount(ROWS.length)} rows are in the DOM</p>
{/snippet}

<Compare dontNote="A plain loop builds an element for every row before the first paint, and keeps them all. Scroll: the count never changes." okNote={`ListPane windows any list longer than ${WINDOW_FROM} rows. Scroll, or click a row and hold ↓ or press End: the count stays at the rows in view plus a few each side.`}>
	{#snippet dont()}
		<div class="pane h-48" {@attach countRows((n) => (every = n))}>
			{@render count(every)}
			<Every rows={ROWS} />
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="pane h-48" {@attach countRows((n) => (windowed = n))}>
			{@render count(windowed)}
			<ListPane items={ROWS} key={(r) => r.id} bind:selected rowHeight="var(--parasol-row-h)" label="Notes, windowed">
				{#snippet row(r)}<ListRow title={r.title} meta={r.meta} />{/snippet}
			</ListPane>
		</div>
	{/snippet}
</Compare>

<style>
	.pane {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
	.count {
		flex: none;
		margin: 0;
		font-size: var(--parasol-type-label);
		font-variant-numeric: tabular-nums;
		color: var(--muted-foreground);
	}
	.count strong {
		color: var(--foreground-strong);
	}
</style>
