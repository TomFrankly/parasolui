<!-- ChatContextMeter: how full the model's context window is, as a ring (no number) in the composer's tools line; green, then yellow past 60%, red past 85% (usageHue). Click it for the count against the window, the percent and the bar. -->
<script lang="ts">
	import { ChatContextMeter } from '@parasolui/ui/chat'
	import { Slider } from '@parasolui/ui/slider'

	const LIMIT = 200_000
	let used = $state(24_000)
</script>

<div class="flex max-w-md flex-col gap-3">
	<div class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
		<span class="text-label text-muted-foreground">Tokens</span>
		<Slider type="single" bind:value={used} min={0} max={LIMIT} step={1000} aria-label="Tokens used" />
	</div>
	<div class="flex items-center gap-2">
		<ChatContextMeter {used} limit={LIMIT} />
		<ChatContextMeter used={used / 4} limit={LIMIT} approximate label="Estimate" />
	</div>
	<p class="text-label text-muted-foreground">Drag the slider: the ring fills and turns yellow past 60% and red past 85%. The second is <code>approximate</code> (“~” before the count: worked out from the text with <code>estimateTokens</code> until the API reports one).</p>
</div>
