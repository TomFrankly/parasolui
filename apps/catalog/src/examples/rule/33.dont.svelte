<!-- Rule 33 broken on purpose: one free 0 to 100 slider that blurs the text and fades it. -->
<script lang="ts">
	import { Slider } from '@parasolui/ui/slider'

	let amount = $state(55)
</script>

<div class="scene ui-lab-hacker">
	<div class="knob grid-cols-[auto_1fr_auto]">
		<span>Glow</span>
		<Slider type="single" bind:value={amount} min={0} max={100} aria-label="Glow, 0 to 100" />
		<span class="num">{amount}</span>
	</div>
	<div class="text" style:filter="blur({amount / 40}px)" style:opacity={1 - amount / 130}>
		<p class="strong font-semibold">Capture saved</p>
		<p class="quiet">3 highlights, 2 notes</p>
	</div>
</div>

<style>
	.scene {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
		color: var(--foreground);
		color-scheme: dark;
	}
	.knob {
		display: grid;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-label);
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-0-5);
	}
	p {
		margin: 0;
	}
	.strong {
		font-size: var(--parasol-type-title);
		color: var(--foreground-strong);
	}
	.quiet {
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
</style>
