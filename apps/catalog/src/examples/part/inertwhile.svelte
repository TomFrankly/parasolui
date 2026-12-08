<!-- inertWhile: a form behind an overlay. While the overlay is open the form takes no click, no Tab and no screen reader. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { inertWhile } from '@parasolui/ui/inert'
	import { Input } from '@parasolui/ui/input'
	import { rememberFocus } from '@parasolui/ui/restore-focus'
	import { tick } from 'svelte'
	import Code from '../../example/Code.svelte'

	let open = $state(false)
	let clicks = $state(0)
	let name = $state('Quarterly report')
	let close = $state<HTMLElement | null>(null)
	let restore: ReturnType<typeof rememberFocus> | null = null

	function show() {
		restore = rememberFocus()
		open = true
	}
	async function hide() {
		open = false
		await tick()
		restore?.()
	}
	$effect(() => close?.focus())
</script>

<div class="flex flex-col gap-3">
	<div class="relative max-w-sm overflow-hidden rounded-md bg-background">
		<div class="behind flex flex-col items-start gap-2 p-3 text-label" {@attach inertWhile(() => open)}>
			<Input bind:value={name} aria-label="File name" />
			<div class="flex flex-wrap items-center gap-2">
				<Button size="sm" variant="secondary" onclick={() => clicks++}>Count a click</Button>
				<Button size="sm" onclick={show}>Export…</Button>
				<span class="text-muted-foreground tabular-nums">{clicks} {clicks === 1 ? 'click' : 'clicks'}</span>
			</div>
		</div>
		{#if open}
			<div class="over absolute inset-0 flex items-center justify-center">
				<div class="card flex items-center gap-3 px-3 py-2 text-label" role="dialog" aria-label="Exporting">
					Exporting “{name}”
					<Button bind:ref={close} size="xs" variant="outline" onclick={hide}>Cancel</Button>
				</div>
			</div>
		{/if}
	</div>
	<p class="m-0 text-label text-muted-foreground">Press Export, then try the form behind the card: click “Count a click”, or press Tab. Nothing behind takes it. Cancel gives the form back. The dimming is this example’s own style on <code>[inert]</code>.</p>
	<Code
		code={`import { inertWhile, pageModal } from '@parasolui/ui/inert'

<main {@attach inertWhile(() => dialogOpen)}>…</main>

// A frame on someone else's page (a content script): everything on the page but the frame.
const undo = pageModal(iframe)
undo()`}
	/>
</div>

<style>
	.behind:global([inert]) {
		opacity: 0.5;
	}
	.over {
		background: color-mix(in oklab, var(--background) 40%, transparent);
	}
	.card {
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--shadow-parasol-lg);
	}
</style>
