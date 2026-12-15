<!-- The chosen demo app, filling the box it's mounted in. `onready` runs once the first one has drawn. -->
<script lang="ts">
	import { installUndoRouter } from '@parasolui/ui/undo'
	import { stage } from './stage.svelte'

	let { onready }: { onready?: () => void } = $props()
	const App = $derived(stage.app)
	// ⌘Z and ⇧⌘Z reach the last thing changed in any demo, wherever focus is (a checked task that left
	// its list, a theme picked in the sidebar), as in the apps they stand for.
	$effect(() => installUndoRouter())
	let told = false
	$effect(() => {
		if (!App || told) return
		told = true
		// Two frames: one for the app to mount, one for it to lay out.
		requestAnimationFrame(() => requestAnimationFrame(() => onready?.()))
	})
</script>

<div class="bg-background text-foreground relative flex min-h-0 min-w-0 flex-1 overflow-hidden" data-demo={stage.current}>
	{#if App}
		{#key stage.current}
			<App />
		{/key}
	{/if}
</div>
