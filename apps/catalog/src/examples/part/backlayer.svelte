<script lang="ts">
	import { goBack, backLayer } from '@parasolui/ui/back-layer'
	import { Button } from '@parasolui/ui/button'

	let open = $state(false)
	// By default a layer takes Back only on a phone in a full-window app; here it always does, so it shows on any screen.
	backLayer({ open: () => open, close: () => (open = false), when: () => true })
</script>

<div class="flex flex-col gap-2">
	<div class="relative flex h-48 max-w-md items-center justify-center overflow-hidden rounded-lg border border-border">
		<Button size="sm" variant="secondary" inert={open} onclick={() => (open = true)}>Show the note</Button>
		{#if open}
			<section class="absolute inset-0 flex flex-col gap-2 bg-popover p-3 text-popover-foreground" aria-label="Note">
				<p class="m-0 flex-1 text-body">The browser’s Back closes this note and leaves you on the page.</p>
				<div class="flex gap-2">
					<Button size="sm" variant="secondary" onclick={() => (open = false)}>Close</Button>
					<Button size="sm" variant="ghost" onclick={goBack}>Browser’s Back</Button>
				</div>
			</section>
		{/if}
	</div>
	<p class="m-0 text-label text-muted-foreground">Open the note, then press the browser’s Back, or swipe back on a phone. Close shuts it too, and takes its history entry off again.</p>
</div>
