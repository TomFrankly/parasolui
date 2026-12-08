<script lang="ts" module>
	export const also = ['part:setmotion']
</script>

<!--
  Rule 74: a panel opened with the kit's reveal. It stops moving for the system's reduced-motion
  setting (reveal checks it, and the duration tokens go to 0) and for an app's Disable animations,
  which calls the kit's one switch, setMotion('reduced') (data-parasol-motion on the root). The switch
  here stands in for that app setting: while it is on, motion stops across the whole catalog.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { setMotion } from '@parasolui/ui/motion/reduced'
	import { reveal } from '@parasolui/ui/motion/reveal'
	import { Switch } from '@parasolui/ui/switch'

	let open = $state(false)
	/** What an app's Disable animations setting would hold. The app hands it to setMotion. */
	let disabled = $state(false)
	$effect(() => {
		setMotion(disabled ? 'reduced' : 'full')
		return () => setMotion('full')
	})

	// Shown only, so you can see what the system asks for. The motion itself never reads this:
	// reveal does its own check.
	let systemReduced = $state(false)
	$effect(() => {
		const query = window.matchMedia('(prefers-reduced-motion: reduce)')
		const read = () => (systemReduced = query.matches)
		read()
		query.addEventListener('change', read)
		return () => query.removeEventListener('change', read)
	})
</script>

<div class="demo">
	<div class="bar">
		<Button size="sm" variant="secondary" aria-expanded={open} onclick={() => (open = !open)}>{open ? 'Hide details' : 'Show details'}</Button>
		<label class="toggle"><Switch bind:checked={disabled} aria-label="Disable animations, in this example" />Disable animations (this example)</label>
	</div>

	<div class="stack min-h-24">
		{#if open}
			<div class="panel" transition:reveal>Captured 12 highlights from 3 pages. The last one was saved a minute ago.</div>
		{/if}
		<p class="below">This line is pushed down. It slides, or it jumps when motion is off.</p>
	</div>

	<p class="note leading-snug">
		Your system asks for reduced motion: <strong class="font-medium">{systemReduced ? 'yes' : 'no'}</strong>. Press Show details: the panel {systemReduced || disabled ? 'appears at once' : 'is uncovered and the line below slides'}.
		To see the other half, turn on Reduce motion in your system’s accessibility settings and press it again. The switch does the same from the app’s side.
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
		flex-wrap: wrap;
		align-items: center;
		gap: var(--parasol-space-2) var(--parasol-space-4);
	}
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-label);
	}
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-label);
	}
	.panel {
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
	}
	.below {
		margin: 0;
		color: var(--muted-foreground);
	}
	.note {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		text-wrap: pretty;
	}
</style>
