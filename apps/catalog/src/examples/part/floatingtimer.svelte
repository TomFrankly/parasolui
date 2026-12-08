<!-- FloatingTimer: in Focus mode, with the status line hidden, a running or paused timer floats in the corner (here the box's corner). Start the timer, then turn Focus mode on; in Paper mode it is frosted over the desk. Offset moves it left of a pane on the right. -->
<script lang="ts">
	import { onDestroy } from 'svelte'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'
	import { Button } from '@parasolui/ui/button'
	import { FloatingTimer, StatusTimer, createWritingTimer } from '@parasolui/ui/writing'

	const timer = createWritingTimer()
	onDestroy(() => timer.destroy())
	let focus = $state(true)
	let paper = $state(false)
	let pane = $state(false)
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-4">
		<Label class="flex items-center gap-2"><Switch bind:checked={focus} />Focus mode</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={paper} />Paper mode</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={pane} />Details pane</Label>
		{#if timer.state === 'idle'}
			<Button size="sm" onclick={() => timer.start()} data-testid="float-start">Start timer</Button>
		{/if}
	</div>
	<!-- The transform makes the box the float's frame, as the window is in an app. -->
	<div class="ft-window relative flex h-64 max-w-2xl overflow-hidden rounded-lg border" class:ft-paper={paper} data-testid="float-window">
		<div class="flex-1 p-6 text-muted-foreground">
			{#if !focus}
				<div class="absolute inset-x-0 bottom-0 flex justify-end border-t bg-background px-2 py-1"><StatusTimer {timer} /></div>
			{/if}
			Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse, I thought I would sail about a little and see the watery part of the world.
		</div>
		{#if pane}<div class="w-[200px] border-l bg-muted p-3 text-label text-muted-foreground">Details</div>{/if}
		<FloatingTimer {timer} shown={focus} {paper} offset={pane ? 200 : 0} />
	</div>
</div>

<style>
	.ft-window {
		transform: translateZ(0);
	}
	.ft-paper {
		background: linear-gradient(135deg, var(--parasol-hue-teal-tint), var(--parasol-hue-blue-tint));
	}
</style>
