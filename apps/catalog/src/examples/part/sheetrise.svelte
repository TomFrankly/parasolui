<!-- sheetRise: a sheet that covers a card. It rises 40% of its own height with a fade, and leaves quicker. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { RISE_FROM, riseDuration, sheetRise } from '@parasolui/ui/motion/rise'
	import { rememberFocus } from '@parasolui/ui/restore-focus'
	import { Switch } from '@parasolui/ui/switch'
	import { tick } from 'svelte'
	import { fade } from 'svelte/transition'

	let open = $state(false)
	let disabled = $state(false)
	let restore: ReturnType<typeof rememberFocus> | null = null
	let done = $state<HTMLElement | null>(null)

	function show() {
		restore = rememberFocus()
		open = true
	}
	async function hide() {
		open = false
		// The card behind is inert until the DOM updates, and an inert button can't take focus.
		await tick()
		restore?.()
	}
	$effect(() => done?.focus())
</script>

<div class="flex flex-col gap-3">
	<label class="flex items-center gap-2 text-label"><Switch bind:checked={disabled} aria-label="Animations disabled" />Animations disabled (<code>disabled</code>)</label>
	<div class="card relative h-44 max-w-xs overflow-hidden">
		<div class="flex h-full flex-col items-start gap-2 p-3 text-body" inert={open}>
			<span class="font-medium">Reading list</span>
			<span class="text-label text-muted-foreground">Twelve articles, three unread.</span>
			<Button size="sm" variant="secondary" onclick={show}>Open Settings</Button>
		</div>
		{#if open}
			<div class="scrim absolute inset-0" transition:fade={{ duration: riseDuration({ reduced: disabled }) }}></div>
			<div class="sheet absolute inset-x-0 bottom-0 flex h-36 flex-col items-start gap-2 p-3 text-body" role="dialog" aria-label="Settings" in:sheetRise={{ disabled }} out:sheetRise={{ out: true, disabled }}>
				<span class="font-medium">Settings</span>
				<span class="text-label text-muted-foreground">Sort by date added.</span>
				<Button bind:ref={done} size="sm" onclick={hide}>Done</Button>
			</div>
		{/if}
	</div>
	<p class="m-0 text-label text-muted-foreground">Open the sheet, then press Done. It comes up {RISE_FROM * 100}% of its own height while it fades in, over {riseDuration()}ms, and leaves in {riseDuration({ out: true })}ms. The scrim fades for <code>riseDuration()</code>.</p>
</div>

<style>
	.card {
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
	.scrim {
		background: color-mix(in oklab, var(--foreground) 20%, transparent);
	}
	.sheet {
		border-radius: var(--parasol-radius-8) var(--parasol-radius-8) 0 0;
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--shadow-parasol-lg);
	}
</style>
