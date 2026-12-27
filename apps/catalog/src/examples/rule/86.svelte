<!-- Rule 86: 2,000 rows drawn all at once, and the same rows drawn as a window that follows the scroll. -->
<script lang="ts">
	import { RowWindow } from '@parasolui/views'
	import Compare from '../../example/Compare.svelte'

	const N = 2000
	const ROWS = Array.from({ length: N }, (_, i) => ({ key: `r${i + 1}`, label: `Entry ${i + 1}` }))
	const win = new RowWindow(
		() => ROWS,
		() => 28,
		{ overscan: 120 },
	)
</script>

<Compare dontNote="Every one of the 2,000 rows is drawn, though only a few are on the screen: it opens slowly and gets slower as the data grows." okNote="Only the rows near the screen are drawn, between two spacers; scroll it and the count stays small.">
	{#snippet dont()}
		<div class="box">
			<p class="count">{N.toLocaleString("en")} rows drawn</p>
			<!-- A scroll box with nothing focusable in it takes the focus itself, so keys can scroll it. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="scroll" role="list" aria-label="All rows drawn" tabindex="0">
				{#each ROWS as r (r.key)}<div class="row" role="listitem">{r.label}</div>{/each}
			</div>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="box">
			<p class="count">{win.visible.length} rows drawn</p>
			<!-- A scroll box with nothing focusable in it takes the focus itself, so keys can scroll it. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="scroll" role="list" aria-label="Rows drawn as a window" tabindex="0" {@attach win.scroller}>
				<div {@attach win.body}></div>
				<div style:height="{win.range.top}px" aria-hidden="true"></div>
				{#each win.visible as r (r.key)}<div class="row" role="listitem" {@attach win.measure(r.key)}>{r.label}</div>{/each}
				<div style:height="{win.range.bottom}px" aria-hidden="true"></div>
			</div>
		</div>
	{/snippet}
</Compare>

<style>
	.box {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		width: 100%;
	}
	.count {
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
	.scroll {
		height: calc(var(--parasol-space-12) * 4);
		overflow-y: auto;
		overscroll-behavior-y: none;
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
	}
	.row {
		height: var(--parasol-space-7);
		display: flex;
		align-items: center;
		padding-inline: var(--parasol-space-3);
		font-size: var(--parasol-type-body);
		border-bottom: 1px solid var(--border);
	}
</style>
