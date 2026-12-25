<script lang="ts">
	// A row as an app draws one: a page with a centered column beside an `end` pane that slides.
	import DockPane from './DockPane.svelte'

	let { open = $bindable(), slide, onclosed, onrefuse, ease = true, float = false, side = 'end' }: { open: boolean; slide?: string; onclosed?: () => void; onrefuse?: () => void; ease?: boolean; float?: boolean; side?: 'start' | 'end' } = $props()
</script>

<div class="row">
	<main><div class="column">page</div></main>
	<DockPane {side} bind:open {slide} {onclosed} {onrefuse} {ease} {float} defaultSize={300} min={200} max={400} room={300} label="Side width"><p>pane</p></DockPane>
</div>
