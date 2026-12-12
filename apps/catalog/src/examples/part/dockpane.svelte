<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { DockPane, Prose } from '@parasolui/ui/desktop'
	import { Slider } from '@parasolui/ui/slider'
	import { ui } from '../../ui.svelte'

	let width = $state(640)
	let open = $state(true)
	let pairWidth = $state(720)
	let navOpen = $state(true)
	let navSize = $state(360)
	let rightOpen = $state(false)
	let refused = $state(false)
	let full = $state(false)
</script>

<div class="flex flex-col gap-3">
	<Prose tone="muted">You're looking at one: this entry pane. Drag its left edge, double-click the edge to reset it, or drag it shut.</Prose>
	<div><Button size="sm" variant="secondary" onclick={() => (ui.entryOpen = false)}>Hide this pane</Button></div>

	<Prose tone="muted">
		Center first, and <code>float</code> when narrow: the inspector below gives up its width before the main area drops under its room (240px). Narrower than that, it lies over the main area's edge with a shadow, leaves a 48px strip uncovered, and Escape closes it. Widen the row and it docks again.
	</Prose>
	<Slider type="single" bind:value={width} min={300} max={760} step={10} aria-label="Width of the row" />
	<div class="row h-44" style:width="{width}px" data-testid="dock-float-row">
		<div class="main">
			<span class="font-medium">Main area</span>
			<span class="text-label text-muted-foreground">{width}px row</span>
			{#if !open}<div><Button size="sm" variant="secondary" onclick={() => (open = true)}>Show the inspector</Button></div>{/if}
		</div>
		<DockPane side="end" bind:open float defaultSize={260} min={200} max={360} room={240} label="Inspector width">
			<div class="inspector">
				<span class="font-medium">Inspector</span>
				<span class="text-label text-muted-foreground">A transient pane: opened from a pick.</span>
				<div><Button size="sm" variant="ghost" onclick={() => (open = false)}>Close</Button></div>
			</div>
		</DockPane>
	</div>

	<Prose tone="muted">
		Two panes share the row: the one you opened or dragged last keeps its width, and the other gives way, down to its minimum, before the main area drops under its room. Widen the navigator, then show the inspector: the navigator narrows for it, and widens again when the inspector closes. If even both minimums don't fit, the inspector stays shut and says so.
	</Prose>
	<Slider type="single" bind:value={pairWidth} min={500} max={900} step={10} aria-label="Width of the two-pane row" />
	<div class="row h-44" style:width="{pairWidth}px" data-testid="dock-pair-row">
		<DockPane side="start" bind:open={navOpen} bind:size={navSize} defaultSize={360} min={140} max={600} room={200} label="Navigator width">
			<div class="inspector">
				<span class="font-medium">Navigator</span>
				<span class="text-label text-muted-foreground tabular-nums">wants {navSize}px</span>
			</div>
		</DockPane>
		<div class="main">
			<span class="font-medium">Main area</span>
			<span class="text-label text-muted-foreground">{pairWidth}px row, keeps 200</span>
			<div class="flex flex-wrap gap-1">
				<!-- The main area keeps only 200px in a phone-wide row: the labels end in an ellipsis there. -->
				<Button size="sm" variant="secondary" class="max-w-full" onclick={() => (navOpen = !navOpen)}><span class="truncate">{navOpen ? 'Hide' : 'Show'} navigator</span></Button>
				<Button size="sm" variant="secondary" class="max-w-full" onclick={() => ((refused = false), (rightOpen = !rightOpen))}><span class="truncate">{rightOpen ? 'Hide' : 'Show'} inspector</span></Button>
			</div>
			{#if refused}<span class="text-label text-muted-foreground" role="status">No room for the inspector</span>{/if}
		</div>
		<DockPane side="end" bind:open={rightOpen} defaultSize={240} min={180} max={360} room={200} label="Inspector width" onrefuse={() => (refused = true)}>
			<div class="inspector">
				<span class="font-medium">Inspector</span>
			</div>
		</DockPane>
	</div>

	<Prose tone="muted">
		<code>fill</code>: a document opened as a full page grows its pane over the list beside it, and shrinks back when it goes back to a side peek. The list keeps its place underneath.
	</Prose>
	<div class="row h-44" data-testid="dock-fill-row">
		<div class="main">
			<span class="font-medium">List</span>
			<span class="text-label text-muted-foreground">Stays where it is</span>
		</div>
		<DockPane side="end" open fill={full} defaultSize={260} min={200} max={360} label="Document width">
			<div class="inspector">
				<span class="font-medium">Document</span>
				<div><Button size="sm" variant="secondary" onclick={() => (full = !full)}>{full ? 'Side peek' : 'Full page'}</Button></div>
			</div>
		</DockPane>
	</div>
</div>

<style>
	.row {
		position: relative;
		display: flex;
		max-width: 100%;
		overflow: hidden;
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-6);
	}
	.main {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		flex: 1;
		min-width: 0;
		padding: var(--parasol-space-3);
	}
	.inspector {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		padding: var(--parasol-space-3);
	}
</style>
