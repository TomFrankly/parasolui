<!--
  fixedFrameOf and toFixedFrame: a card scaled with a transform, like the popup card. A
  position: fixed label inside it should sit under the dot. With viewport pixels it lands
  somewhere else; converted to the card's frame it lands right.
-->
<script lang="ts">
	import { fixedFrameOf, toFixedFrame } from '@parasolui/ui/fixedFrame'
	import { Slider } from '@parasolui/ui/slider'
	import { Switch } from '@parasolui/ui/switch'

	let scale = $state(125)
	let convert = $state(true)
	let card = $state<HTMLElement | null>(null)
	let dot = $state<HTMLElement | null>(null)
	let frame = $state({ left: 0, top: 0, scale: 1 })
	let wanted = $state({ left: 0, top: 0 })
	const placed = $derived(convert ? toFixedFrame(frame, wanted) : wanted)
	const px = (n: number) => `${Math.round(n)}px`

	function measure() {
		if (!card || !dot) return
		frame = fixedFrameOf(card)
		// Where the label should go, in viewport pixels: just under the dot.
		const box = dot.getBoundingClientRect()
		wanted = { left: box.left, top: box.bottom + 4 }
	}
	$effect(() => {
		void scale
		measure()
		// The page scrolls and resizes under a fixed element: measure again.
		window.addEventListener('scroll', measure, true)
		window.addEventListener('resize', measure)
		return () => {
			window.removeEventListener('scroll', measure, true)
			window.removeEventListener('resize', measure)
		}
	})
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-md flex-wrap items-center gap-x-4 gap-y-2 text-label">
		<span class="flex min-w-40 flex-1 items-center gap-3">
			<span class="text-muted-foreground">Scale</span>
			<Slider type="single" bind:value={scale} min={75} max={150} step={5} aria-label="Card scale" aria-valuetext="{scale}%" />
			<span class="w-10 text-end tabular-nums">{scale}%</span>
		</span>
		<label class="flex items-center gap-2"><Switch bind:checked={convert} aria-label="Convert with toFixedFrame" />Convert with <code>toFixedFrame</code></label>
	</div>
	<div class="scene h-40 max-w-md overflow-hidden">
		<div bind:this={card} class="card h-20 w-48 origin-top-left p-3 text-label" style:transform="scale({scale / 100})">
			<span class="flex items-center gap-2">A scaled card <span bind:this={dot} class="dot size-2"></span></span>
			<span class="tip fixed px-1.5 py-0.5 text-caption" style:left="{placed.left}px" style:top="{placed.top}px">Under the dot</span>
		</div>
	</div>
	<div class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-label tabular-nums">
		<code>fixedFrameOf(card)</code><span>left {px(frame.left)}, top {px(frame.top)}, scale {frame.scale.toFixed(2)}</span>
		<span class="text-muted-foreground">The dot on screen</span><span>left {px(wanted.left)}, top {px(wanted.top)}</span>
		<code>toFixedFrame(frame, …)</code><span>left {px(toFixedFrame(frame, wanted).left)}, top {px(toFixedFrame(frame, wanted).top)}</span>
	</div>
	<p class="m-0 text-label text-muted-foreground">Turn the switch off: the label is given the dot’s screen position, but inside a transformed card those numbers are measured from the card and scaled, so it lands far away (the scene clips it, so it may be out of sight). Turn it on and it sits under the dot at any scale.</p>
</div>

<style>
	.scene {
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
	.card {
		border-radius: var(--parasol-radius-8);
		background: var(--card);
		color: var(--card-foreground);
		box-shadow: var(--shadow-parasol-sm);
	}
	.dot {
		display: inline-block;
		border-radius: var(--parasol-radius-6);
		background: var(--primary);
	}
	.tip {
		border-radius: var(--parasol-radius-6);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--shadow-parasol-sm);
		white-space: nowrap;
	}
</style>
