<!-- Speed by size: on in the kit (the duration tokens and duration-ladder.css). The switch turns the stylesheet off page-wide. The times shown are measured. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as Dialog from '@parasolui/ui/dialog'
	import * as Popover from '@parasolui/ui/popover'
	import { Switch } from '@parasolui/ui/switch'
	import { setFlourishFlags } from '@parasolui/ui/flourish/flag.svelte'

	let on = $state(true)
	// Page-wide while this example is open, like a host's preview: off lists the piece in
	// <html data-parasol-flourish-off>, which switches its stylesheet off.
	$effect(() => {
		setFlourishFlags({ 'duration-ladder': on })
		return () => setFlourishFlags({})
	})

	type Times = { opens: string; closes: string }
	let popoverOpen = $state(false)
	let dialogOpen = $state(false)
	let popoverEl = $state<HTMLElement | null>(null)
	let dialogEl = $state<HTMLElement | null>(null)
	let popover = $state<Times>({ opens: '–', closes: '–' })
	let dialog = $state<Times>({ opens: '–', closes: '–' })

	/** The element's motion length as it runs, in ms: the Dialog plays keyframes, the popover transitions (.parasol-pop). */
	function measured(el: HTMLElement): string {
		const style = getComputedStyle(el)
		const first = (style.animationName === 'none' ? style.transitionDuration : style.animationDuration).split(',')[0]!.trim()
		const ms = first.endsWith('ms') ? parseFloat(first) : parseFloat(first) * 1000
		return `${Math.round(ms)}ms`
	}
	function watch(el: HTMLElement | null, open: boolean, times: Times) {
		if (!el) return
		const frame = requestAnimationFrame(() => {
			if (!el.isConnected) return
			if (open) times.opens = measured(el)
			else times.closes = measured(el)
		})
		return () => cancelAnimationFrame(frame)
	}
	$effect(() => watch(popoverEl, popoverOpen, popover))
	$effect(() => watch(dialogEl, dialogOpen, dialog))
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={on} aria-label="Speed by size" />Speed by size</label>
	<div class="grid grid-cols-[auto_1fr_1fr] items-center gap-x-4 gap-y-2">
		<span></span>
		<span class="head">Opens in</span>
		<span class="head">Closes in</span>

		<Popover.Root bind:open={popoverOpen}>
			<Popover.Trigger>
				{#snippet child({ props })}<Button {...props} variant="outline" size="sm">Popover</Button>{/snippet}
			</Popover.Trigger>
			<Popover.Content bind:ref={popoverEl} align="start">
				<p class="m-0">A small thing. Click away to close it.</p>
			</Popover.Content>
		</Popover.Root>
		<span class="time">{popover.opens}</span>
		<span class="time">{popover.closes}</span>

		<Dialog.Root bind:open={dialogOpen}>
			<Dialog.Trigger>
				{#snippet child({ props })}<Button {...props} variant="outline" size="sm">Dialog</Button>{/snippet}
			</Dialog.Trigger>
			<Dialog.Content bind:ref={dialogEl}>
				<Dialog.Header>
					<Dialog.Title>A bigger thing</Dialog.Title>
					<Dialog.Description>Press Esc to close it.</Dialog.Description>
				</Dialog.Header>
			</Dialog.Content>
		</Dialog.Root>
		<span class="time">{dialog.opens}</span>
		<span class="time">{dialog.closes}</span>
	</div>
	<p class="caption">
		Open and close each one, then flip the switch and do it again. The times are read from the element while it animates. The ladder gives
		menus and popovers the base step (150ms) and dialogs the slow step (220ms), and each closes over 70% of its step: 105ms and 154ms. Spring
		easing is on too, so both open over the spring’s settle time (424ms) instead. The kit loads <code>duration-ladder.css</code>, so this is
		on everywhere; the switch turns the stylesheet off for the whole page while this example is open (the duration tokens stay).
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.head {
		font-size: var(--parasol-type-label);
		color: var(--subtle-foreground);
	}
	.time {
		font-size: var(--parasol-type-body);
		font-variant-numeric: tabular-nums;
	}
</style>
