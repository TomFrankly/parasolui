<!-- Box selection over a long list drawn with RowWindow: drag from the space beside the rows (or a
     row's own empty space) and the rows the box touches are selected; near the top or bottom the
     list scrolls. ⇧ adds to the selection; a click without a drag clears it. -->
<script lang="ts">
	import { RowWindow } from '@parasolui/ui/row-window.svelte'
	import { boxSelect } from '@parasolui/ui/box-select'
	import { formatCount } from '@parasolui/ui/desktop'

	const rows = Array.from({ length: 1000 }, (_, i) => ({ key: `r${i}`, n: i + 1 }))
	const ids = rows.map((r) => r.key)
	let selected = $state<string[]>([])
	const picked = $derived(new Set(selected))
	const win = new RowWindow(() => rows, () => 32)
</script>

<div
	class="scroller h-64 parasol-focus-inset"
	role="listbox"
	aria-label="Rows"
	aria-multiselectable="true"
	tabindex="-1"
	{@attach win.scroller}
	{@attach boxSelect({ items: () => ids, selected: () => selected, select: (next) => (selected = next), clear: () => (selected = []), fromItems: true })}
>
	<div class="body" {@attach win.body}>
		<div style:height="{win.range.top}px"></div>
		{#each win.visible as r (r.key)}
			<div class="row" class:on={picked.has(r.key)} role="option" aria-selected={picked.has(r.key)} data-item-id={r.key} {@attach win.measure(r.key)}>Row {r.n}</div>
		{/each}
		<div style:height="{win.range.bottom}px"></div>
	</div>
</div>
<p class="readout">{formatCount(selected.length)} of {formatCount(rows.length)} rows selected.</p>

<style>
	.scroller {
		overflow-y: auto;
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
	.body {
		padding: var(--parasol-space-2) var(--parasol-space-8);
	}
	.row {
		padding: var(--parasol-space-1-5) var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		user-select: none;
	}
	.row.on {
		background: var(--accent);
	}
	.readout {
		margin-top: var(--parasol-space-2);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
</style>
