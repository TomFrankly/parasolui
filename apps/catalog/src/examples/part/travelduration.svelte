<!-- travelDuration: drag the distance, read the duration. A dot travels that far in that time. -->
<script lang="ts">
	import { motion } from '@parasolui/tokens/native'
	import { Button } from '@parasolui/ui/button'
	import { EXIT_FACTOR, TRAVEL_MS_PER_PX, travelDuration } from '@parasolui/ui/motion/travel'
	import { Slider } from '@parasolui/ui/slider'
	import { Switch } from '@parasolui/ui/switch'

	const MAX = 800
	let distance = $state(240)
	let out = $state(false)
	const ms = $derived(travelDuration(distance, { out }))
	const raw = $derived(motion.duration.fast + distance * TRAVEL_MS_PER_PX)

	let dot = $state<HTMLElement | null>(null)
	let playing: Animation | null = null
	function play() {
		playing?.cancel()
		const track = dot?.parentElement
		if (!dot || !track || ms <= 0) return
		// The track stands for 800px, so the dot covers the same share of it.
		const px = (distance / MAX) * (track.clientWidth - dot.offsetWidth)
		playing = dot.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${px}px)` }], { duration: ms, easing: getComputedStyle(dot).getPropertyValue(out ? '--parasol-ease-exit' : '--parasol-ease-in').trim() || 'ease', fill: 'forwards' })
	}
</script>

<div class="flex max-w-md flex-col gap-3">
	<div class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-label">
		<span class="text-muted-foreground">Distance</span>
		<Slider type="single" bind:value={distance} min={0} max={MAX} step={10} aria-label="Distance" aria-valuetext="{distance} pixels" />
		<span class="w-14 text-end tabular-nums">{distance}px</span>
	</div>
	<label class="flex items-center gap-2 text-label"><Switch bind:checked={out} aria-label="An exit" />An exit (<code>out: true</code>)</label>
	<div class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-label">
		<code>travelDuration({distance}{out ? ', { out: true }' : ''})</code><span class="font-semibold tabular-nums">{ms}ms</span>
		<span class="text-muted-foreground">fast + {TRAVEL_MS_PER_PX}ms per px</span><span class="tabular-nums text-muted-foreground">{motion.duration.fast} + {Math.round(distance * TRAVEL_MS_PER_PX)} = {Math.round(raw)}ms</span>
		<span class="text-muted-foreground">Kept between slow and page</span><span class="tabular-nums text-muted-foreground">{motion.duration.slow}ms to {motion.duration.page}ms{out ? `, then × ${EXIT_FACTOR}` : ''}</span>
	</div>
	<div class="flex items-center gap-3">
		<Button size="sm" variant="secondary" onclick={play}>Play</Button>
		<div class="track h-3 min-w-0 flex-1"><span bind:this={dot} class="dot size-3"></span></div>
	</div>
	<p class="m-0 text-label text-muted-foreground">Drag the distance and press Play. A short hop never drops below {motion.duration.slow}ms and a long one never passes {motion.duration.page}ms. With reduced motion the answer is 0.</p>
</div>

<style>
	.track {
		border-radius: var(--parasol-radius-6);
		background: var(--background);
	}
	.dot {
		display: block;
		border-radius: var(--parasol-radius-6);
		background: var(--primary);
	}
</style>
