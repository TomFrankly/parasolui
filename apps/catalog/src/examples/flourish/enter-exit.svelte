<!-- Exit faster than enter: a kit DropdownMenu with its open and close lengths measured. Built into the menu classes, so there is no off switch. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { Switch } from '@parasolui/ui/switch'

	let slow = $state(false)
	let open = $state(false)
	let menu = $state<HTMLElement | null>(null)
	let opens = $state('–')
	let closes = $state('–')

	/** The menu's transition length as it runs (it moves on transitions, .parasol-pop), in ms. */
	function measured(el: HTMLElement): string {
		const first = getComputedStyle(el).transitionDuration.split(',')[0]!.trim()
		const ms = first.endsWith('ms') ? parseFloat(first) : parseFloat(first) * 1000
		return `${Math.round(ms)}ms`
	}
	$effect(() => {
		const el = menu
		const isOpen = open
		if (!el) return
		const frame = requestAnimationFrame(() => {
			if (!el.isConnected) return
			if (isOpen) opens = measured(el)
			else closes = measured(el)
		})
		return () => cancelAnimationFrame(frame)
	})
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={slow} aria-label="Slow motion" />Slow motion</label>
	<div class="flex flex-wrap items-center gap-4">
		<DropdownMenu.Root bind:open>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}<Button {...props} variant="outline" size="sm">Open the menu</Button>{/snippet}
			</DropdownMenu.Trigger>
			<!-- Slow motion sets this one menu's base step; the menu's own classes take 70% of it for the exit. -->
			<DropdownMenu.Content bind:ref={menu} class={slow ? 'motion-safe:[--parasol-duration-base:600ms]' : ''}>
				<DropdownMenu.Item>Rename</DropdownMenu.Item>
				<DropdownMenu.Item>Duplicate</DropdownMenu.Item>
				<DropdownMenu.Item>Move to…</DropdownMenu.Item>
				<DropdownMenu.Item variant="destructive">Delete</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		<span class="time">Opens in <b class="font-medium">{opens}</b></span>
		<span class="time">Closes in <b class="font-medium">{closes}</b></span>
	</div>
	<p class="caption">
		Open the menu, then press Esc. It arrives over the base step and leaves in 70% of that; the times are read from the menu while it animates.
		This is on in the catalog and can’t be switched off: it is written into the classes every kit menu and popover uses, and no flag reads it.
		Slow motion stretches this one menu’s base step to 600ms so you can see both halves.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.time {
		font-size: var(--parasol-type-body);
		font-variant-numeric: tabular-nums;
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
