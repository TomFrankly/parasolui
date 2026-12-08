<!--
  Rule 61: a drawer whose travel you choose takes its duration from travelDuration(distance), and
  leaves at 70% of it. A sheet over the card rises 40% of its height with a fade (sheetRise).
-->
<script lang="ts">
	import { motion } from '@parasolui/tokens/native'
	import { Button } from '@parasolui/ui/button'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { motionEnabled } from '@parasolui/ui/motion/flip'
	import { riseDuration, sheetRise } from '@parasolui/ui/motion/rise'
	import { bezier, travelDuration } from '@parasolui/ui/motion/travel'

	type Reach = 'narrow' | 'half' | 'full'
	const SHARE: Record<Reach, number> = { narrow: 0.25, half: 0.5, full: 1 }
	let reach = $state<Reach>('full')
	let drawerOpen = $state(false)
	let sheetOpen = $state(false)
	let stageWidth = $state(0)

	/** How far the drawer travels: its own width, in layout px. */
	const distance = $derived(Math.round(stageWidth * SHARE[reach]))
	const still = () => !motionEnabled()

	const easeIn = bezier(motion.easing.in)
	const easeOut = bezier(motion.easing.out)
	function drawer(node: HTMLElement, { out = false }: { out?: boolean } = {}) {
		return {
			duration: travelDuration(node.offsetWidth, { out, reduced: still() }),
			easing: out ? easeOut : easeIn,
			css: (t: number) => `transform: translateX(${(t - 1) * 100}%)`,
		}
	}
</script>

<div class="demo">
	<div class="bar">
		<SegmentedControl
			bind:value={reach}
			label="Drawer width"
			options={[
				{ value: 'narrow', label: 'Narrow' },
				{ value: 'half', label: 'Half' },
				{ value: 'full', label: 'Full' },
			]}
		/>
		<Button size="sm" variant="secondary" aria-pressed={drawerOpen} onclick={() => (drawerOpen = !drawerOpen)}>Drawer</Button>
		<Button size="sm" variant="secondary" aria-pressed={sheetOpen} onclick={() => (sheetOpen = !sheetOpen)}>Sheet</Button>
	</div>

	<div class="stage h-28" bind:clientWidth={stageWidth}>
		<span class="card">The card</span>
		{#if drawerOpen}
			<div class="drawer font-medium" style:width="{SHARE[reach] * 100}%" in:drawer out:drawer={{ out: true }}>Drawer</div>
		{/if}
		{#if sheetOpen}
			<div class="sheet font-medium" in:sheetRise={{ disabled: still() }} out:sheetRise={{ out: true, disabled: still() }}>Sheet</div>
		{/if}
	</div>

	<p class="note leading-snug">
		Drawer: {distance}px of travel, so {travelDuration(distance)}ms in and {travelDuration(distance, { out: true })}ms out. Change the width and press Drawer again: a longer trip takes longer, within {motion.duration.slow} to {motion.duration.page}ms.
		Sheet: it doesn’t draw its whole trip. It rises 40% of its height with a fade, {riseDuration()}ms in and {riseDuration({ out: true })}ms out.
	</p>
</div>

<style>
	.demo {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		min-width: 0;
	}
	.stage {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		border-radius: var(--parasol-radius-6);
		background: var(--background);
		font-size: var(--parasol-type-label);
	}
	.card {
		color: var(--subtle-foreground);
	}
	.drawer,
	.sheet {
		position: absolute;
		inset-block: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--card);
		color: var(--card-foreground);
		box-shadow: var(--shadow-parasol-lg);
	}
	.drawer {
		left: 0;
	}
	.sheet {
		inset-inline: 0;
	}
</style>
