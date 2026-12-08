<!-- Rule 1: a drop zone with a dashed edge, and the same zone as a fill that answers the pointer. -->
<script lang="ts">
	import Compare from '../../example/Compare.svelte'
	import Dashed from './1.dont.svelte'

	let over = $state(false)
</script>

<Compare dontNote="A dashed edge is the usual way to say “drop here”. It is never used." okNote="A solid fill. Point at it: the fill and edge change, which is the “drop here” signal.">
	{#snippet dont()}<Dashed />{/snippet}
	{#snippet ok()}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="drop" data-over={over || undefined} onpointerenter={() => (over = true)} onpointerleave={() => (over = false)}>
			{over ? 'Let go to add it' : 'Drop a file here'}
		</div>
	{/snippet}
</Compare>

<style>
	.drop {
		padding: var(--parasol-space-4);
		border-radius: var(--parasol-radius-8);
		background: var(--parasol-tint-hover);
		box-shadow: inset 0 0 0 1px var(--border);
		text-align: center;
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
		&[data-over] {
			background: var(--parasol-tint-active);
			box-shadow: inset 0 0 0 1px var(--primary);
			color: var(--foreground-strong);
		}
	}
</style>
