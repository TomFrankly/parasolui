<!-- A virtual list built by hand on @parasolui/ui/list: windowOf picks the rows, revealOffset scrolls to one. -->
<script lang="ts">
	import * as Select from '@parasolui/ui/select'
	import { Button } from '@parasolui/ui/button'
	import { scrollStop } from '@parasolui/ui/desktop'
	import { formatCount } from '@parasolui/ui/text'
	import { WINDOW_FROM, pageRows, revealOffset, windowOf } from '@parasolui/ui/list'

	const OPTIONS = [
		{ value: '100', label: '100 rows' },
		{ value: '1000', label: '1,000' },
		{ value: '100000', label: '100,000' },
	]
	let size = $state('1000')
	const count = $derived(Number(size))

	let scroller = $state<HTMLElement | null>(null)
	let rowHeight = $state(0)
	let viewport = $state(0)
	let scrollTop = $state(0)

	const win = $derived(windowOf(scrollTop, viewport, rowHeight, count))
	const rows = $derived(Array.from({ length: win.end - win.start }, (_, j) => win.start + j))
	const middle = $derived(Math.floor(count / 2))

	function reveal(index: number) {
		if (!scroller) return
		const top = revealOffset(index, { scrollTop: scroller.scrollTop, viewport, rowHeight, count })
		if (top !== null) scroller.scrollTop = scrollTop = top
	}
</script>

<div class="flex flex-col gap-2">
	<div class="flex flex-wrap items-center gap-2">
		<label class="flex items-center gap-2 text-label">Rows
			<Select.Root type="single" bind:value={size} onValueChange={() => reveal(0)}>
				<Select.Trigger size="sm" aria-label="How many rows">{OPTIONS.find((o) => o.value === size)?.label}</Select.Trigger>
				<Select.Content align="end">
					{#each OPTIONS as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
				</Select.Content>
			</Select.Root>
		</label>
		<Button size="sm" variant="secondary" onclick={() => reveal(middle)}>Reveal row {formatCount(middle + 1)}</Button>
	</div>
	<div class="probe h-8" aria-hidden="true" bind:clientHeight={rowHeight}></div>
	<div class="scroller h-48 parasol-focus-inset" role="list" aria-label="Rows" {@attach scrollStop()} bind:this={scroller} bind:clientHeight={viewport} onscroll={() => (scrollTop = scroller!.scrollTop)}>
		<div class="track" style:height="{count * rowHeight}px">
			<div class="window" style:transform="translateY({win.start * rowHeight}px)">
				{#each rows as i (i)}
					<div class="row h-8" role="listitem" data-middle={i === middle || undefined}>Row {formatCount(i + 1)}</div>
				{/each}
			</div>
		</div>
	</div>
	<p class="readout">
		windowOf({Math.round(scrollTop)}, {viewport}, {rowHeight}, {count}) → start {win.start}, end {win.end}: {win.end - win.start} of {formatCount(count)} rows are in the page. pageRows → {pageRows(viewport, rowHeight)}.
	</p>
	<p class="caption">Scroll the box and watch the window move. Up to {WINDOW_FROM} rows (WINDOW_FROM) it draws them all: try 100.</p>
</div>

<style>
	.probe {
		position: absolute;
		visibility: hidden;
		pointer-events: none;
		width: 0;
	}
	.scroller {
		overflow-y: auto;
		overscroll-behavior-y: none;
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
	.track {
		position: relative;
	}
	.row {
		display: flex;
		align-items: center;
		padding: 0 var(--parasol-space-3);
		font-size: var(--parasol-type-body);
		font-variant-numeric: tabular-nums;
		&[data-middle] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
	.readout {
		margin: 0;
		font-family: var(--parasol-font-mono);
		font-size: var(--parasol-type-label);
		font-variant-numeric: tabular-nums;
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
