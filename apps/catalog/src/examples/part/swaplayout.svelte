<!--
  swapLayout: a scene that switches between one column and two as a view transition. The two
  panes are named only while <html> has the parasol-layout-swap class, so they travel; the rest
  crossfades.
-->
<script module lang="ts">
	export const also = ['flourish:view-transition']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { swapLayout } from '@parasolui/ui/motion/swap'
	import { Switch } from '@parasolui/ui/switch'
	import { tick } from 'svelte'
	import Code from '../../example/Code.svelte'

	let two = $state(false)
	let reduced = $state(false)
	let detail = $state<HTMLElement | null>(null)
	const supported = typeof document.startViewTransition === 'function'

	function swap() {
		void swapLayout(
			async () => {
				two = !two
				await tick()
			},
			{
				// How far the detail pane moves sets the duration (travelDuration). It goes right
				// and up, so left minus top changes by the whole trip.
				distance: () => {
					const box = detail?.getBoundingClientRect()
					return box ? box.left - box.top : 0
				},
				reduced,
			},
		)
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-3">
		<Button size="sm" variant="secondary" onclick={swap}>{two ? 'One column' : 'Two columns'}</Button>
		<label class="flex items-center gap-2 text-label"><Switch bind:checked={reduced} aria-label="Animations disabled" />Animations disabled (<code>reduced</code>)</label>
	</div>
	<div class={['grid max-w-md gap-2 text-label', two ? 'grid-cols-2' : 'grid-cols-1']}>
		<div class="pane list flex flex-col gap-1 p-3">
			<span class="font-medium">Inbox</span>
			<span class="text-muted-foreground">Invoice for March</span>
			<span class="text-muted-foreground">Lunch on Friday?</span>
		</div>
		<div bind:this={detail} class="pane detail flex flex-col gap-1 p-3">
			<span class="font-medium">Invoice for March</span>
			<span class="text-muted-foreground">Due on the 14th. Thank you for paying on time.</span>
		</div>
	</div>
	<p class="m-0 text-label text-muted-foreground">
		Press the button. The second pane travels to its new place and both resize, in one motion. With the switch on the layout just changes.
		{#if !supported}This browser has no view transitions, so the layout just changes here.{/if}
	</p>
	<Code
		code={`import { swapLayout } from '@parasolui/ui/motion/swap'
import { tick } from 'svelte'

swapLayout(async () => {
	two = !two
	await tick()
}, { distance: () => detail.getBoundingClientRect().left })

/* Name the parts that are in both layouts, only during a swap. */
:global(html.parasol-layout-swap) .detail { view-transition-name: mail-detail; }`}
	/>
</div>

<style>
	.pane {
		border-radius: var(--parasol-radius-6);
		background: var(--background);
	}
	:global(html.parasol-layout-swap) .list {
		view-transition-name: parasol-example-swap-list;
	}
	:global(html.parasol-layout-swap) .detail {
		view-transition-name: parasol-example-swap-detail;
	}
</style>
