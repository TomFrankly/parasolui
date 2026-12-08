<!--
  reveal: a block that comes and goes with a clip, while what follows it slides with a transform.
  Written as in:reveal out:reveal: reveal tells leaving from arriving by the direction Svelte
  passes, and transition:reveal passes 'both' for the two.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { reveal } from '@parasolui/ui/motion/reveal'

	let open = $state(false)
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-sm flex-col gap-2 rounded-md bg-background p-3 text-body">
		<div class="flex items-center justify-between gap-3">
			<span class="font-medium">Shipping</span>
			<Button size="sm" variant="secondary" aria-expanded={open} onclick={() => (open = !open)}>{open ? 'Hide the details' : 'Show the details'}</Button>
		</div>
		{#if open}
			<div class="flex flex-col gap-1 text-label text-muted-foreground" in:reveal out:reveal>
				<span>Leaves the warehouse on Tuesday.</span>
				<span>Arrives in two to four working days.</span>
				<span>A signature is needed at the door.</span>
			</div>
		{/if}
		<div class="flex items-center justify-between gap-3 text-label">
			<span class="text-muted-foreground">Total</span>
			<span class="font-medium tabular-nums">$48.00</span>
		</div>
	</div>
	<p class="m-0 text-label text-muted-foreground">Press the button. The details are uncovered from their top edge, and the Total line slides down with them. Nothing changes height frame by frame: the block is laid out once at full size.</p>
</div>
