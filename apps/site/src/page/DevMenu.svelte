<!--
  The dev server's own menu (main.ts mounts it in dev only; a build has none of it): a round wrench
  button at the bottom right with Markup (the kit's markup mode, for typing over the page's words in
  place and copying the changes as one prompt) and the Look lab (LookLab.svelte, the design
  gallery's looks tried on this page). Drag the button to move it off something it covers; where it
  was left is kept.
-->
<script lang="ts">
	import { MarkupMode, markup, setMarkup } from '@parasolui/markup'
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { shellTooltip, ShellTooltipHost } from '@parasolui/ui/desktop'
	import LookLab from './LookLab.svelte'

	let root = $state<HTMLElement | null>(null)
	const OPEN = 'parasolui-site:look-lab-open'
	let labOpen = $state(localStorage.getItem(OPEN) === 'open')
	$effect(() => localStorage.setItem(OPEN, labOpen ? 'open' : 'closed'))

	let menuOpen = $state(false)

	// Where the button sits, as its distance from the window's right and bottom edges.
	const PLACE = 'parasolui-site:dev-button'
	const MARGIN = 8
	const SIZE = 40
	const saved = (() => {
		try {
			return JSON.parse(localStorage.getItem(PLACE) ?? '') as { right: number; bottom: number }
		} catch {
			return null
		}
	})()
	let right = $state(saved?.right ?? 16)
	let bottom = $state(saved?.bottom ?? 16)
	const clampTo = (v: number, room: number) => Math.max(MARGIN, Math.min(room - SIZE - MARGIN, v))

	/** How far the pointer goes before a press is a drag rather than a click. */
	const SLOP = 4
	/**
	 * Takes the press before the menu's trigger does (it opens on press): a drag moves the button,
	 * a press that doesn't move opens the menu on release. Keys still reach the trigger.
	 */
	function press(e: PointerEvent) {
		if (e.button !== 0) return
		e.preventDefault()
		e.stopPropagation()
		const el = e.currentTarget as HTMLElement
		const start = { x: e.clientX, y: e.clientY, right, bottom }
		let dragged = false
		el.setPointerCapture(e.pointerId)
		const move = (m: PointerEvent) => {
			const dx = m.clientX - start.x
			const dy = m.clientY - start.y
			if (!dragged && Math.hypot(dx, dy) < SLOP) return
			dragged = true
			right = clampTo(start.right - dx, innerWidth)
			bottom = clampTo(start.bottom - dy, innerHeight)
		}
		const up = () => {
			el.removeEventListener('pointermove', move)
			el.removeEventListener('pointerup', up)
			el.removeEventListener('pointercancel', up)
			if (dragged) localStorage.setItem(PLACE, JSON.stringify({ right, bottom }))
			else menuOpen = !menuOpen
		}
		el.addEventListener('pointermove', move)
		el.addEventListener('pointerup', up)
		el.addEventListener('pointercancel', up)
	}

	// A smaller window keeps the button on screen.
	$effect(() => {
		const fit = () => {
			right = clampTo(right, innerWidth)
			bottom = clampTo(bottom, innerHeight)
		}
		fit()
		addEventListener('resize', fit)
		return () => removeEventListener('resize', fit)
	})
</script>

<MarkupMode app="Parasol UI landing page" />
<div class="lp-dev parasol-desktop" bind:this={root} style:right="{right}px" style:bottom="{bottom}px">
	<DropdownMenu.Root bind:open={menuOpen}>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<!-- The press is press()'s (drag or open); the trigger keeps keys and its ARIA. -->
				<span class="lp-dev-grip" onpointerdowncapture={press}>
					<Button {...props} variant="outline" size="icon" class="lp-dev-button" aria-label="Dev menu" {@attach shellTooltip('Dev menu · drag to move')}>
						<ParasolIcon name="lucide:wrench" class="size-4.5" />
					</Button>
				</span>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="end" side="top" class="min-w-56">
			<DropdownMenu.CheckboxItem bind:checked={() => markup.on, (on) => setMarkup(on)}>
				<ParasolIcon name="lucide:pencil-line" />Markup<DropdownMenu.Shortcut keys={['⌥', '⇧', 'M']} />
			</DropdownMenu.CheckboxItem>
			<DropdownMenu.CheckboxItem bind:checked={labOpen}>
				<ParasolIcon name="lucide:palette" />Look lab
			</DropdownMenu.CheckboxItem>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
	<LookLab bind:open={labOpen} />
	<ShellTooltipHost {root} />
</div>

<style>
	.lp-dev {
		position: fixed;
		z-index: 40;
	}
	.lp-dev-grip {
		display: block;
		touch-action: none;
	}
	.lp-dev-grip :global(.lp-dev-button) {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		background: var(--background);
		box-shadow: 0 6px 18px -8px color-mix(in srgb, var(--foreground) 35%, transparent);
	}
</style>
