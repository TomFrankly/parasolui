<!-- Rule 53: change the text size. Icons at a fixed size stay put and push the lines apart; icons at 1em follow the text. -->
<script lang="ts">
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'

	type Step = 'caption' | 'body' | 'heading'
	let step = $state<Step>('body')
	const STEPS: { value: Step; label: string }[] = [
		{ value: 'caption', label: 'Small' },
		{ value: 'body', label: 'Body' },
		{ value: 'heading', label: 'Large' },
	]
</script>

{#snippet lines(icon: string)}
	<div class="lines" style:font-size="var(--parasol-type-{step})">
		<span class="line">Library<ParasolIcon name="lucide:chevron-right" class={icon} />Books<ParasolIcon name="lucide:chevron-right" class={icon} />Dune</span>
		<span class="line"><ParasolIcon name="lucide:star" class={icon} />Starred<ParasolIcon name="lucide:clock" class={icon} />Read last week</span>
		<span class="line">A line with no icon</span>
	</div>
{/snippet}

<div class="pick">
	<span>Text size</span>
	<SegmentedControl bind:value={step} label="Text size" options={STEPS} />
</div>

<Compare dontNote="The icons are a fixed 20px. At Small they tower over the words and make their lines taller than the plain one. They never change with the text." okNote="The icons are 1em, centered on the text. They grow and shrink with it, and all three lines stay the same height.">
	{#snippet dont()}{@render lines('size-5')}{/snippet}
	{#snippet ok()}{@render lines('size-[1em]')}{/snippet}
</Compare>

<style>
	.pick {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-3);
		margin-bottom: var(--parasol-space-3);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.lines {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--parasol-space-1);
	}
	.line {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--parasol-space-1);
		background: var(--parasol-tint-hover);
		border-radius: var(--parasol-radius-6);
		padding: 0 var(--parasol-space-1);
	}
</style>
