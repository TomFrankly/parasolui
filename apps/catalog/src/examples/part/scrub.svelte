<!-- scrub: drag a label to change its number, as in design apps. -->
<script lang="ts">
	import { scrub, modKey } from '@parasolui/ui/pointer'

	let size = $state(16)
	let cutoff = $state(2000)
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-xs flex-col gap-2 text-body">
		<div class="flex items-center justify-between gap-3">
			<span class="text-foreground select-none" {@attach scrub({ get: () => size, set: (n) => (size = n), min: 8, max: 64, step: 1, reset: 16 })}>Size</span>
			<output class="tabular-nums" aria-label="Size">{size} px</output>
		</div>
		<div class="flex items-center justify-between gap-3">
			<span class="text-foreground select-none" {@attach scrub({ get: () => cutoff, set: (n) => (cutoff = n), min: 20, max: 20000, step: 1, log: true, reset: 2000 })}>Cutoff</span>
			<output class="tabular-nums" aria-label="Cutoff">{cutoff} Hz</output>
		</div>
	</div>
	<p class="text-label text-muted-foreground">Drag Size or Cutoff left and right. Shift lands on round values, {modKey} goes at a quarter of the speed, and Cutoff drags on a log scale. Double-click a label to go back to its default.</p>
</div>
