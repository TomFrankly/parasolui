<!--
  Rule 30: one choice of three, as three separate buttons (three Tab stops, no arrow keys) and as
  the kit ToggleGroup (one Tab stop, arrows inside, Home and End, Tab leaves).
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { ToggleGroup, ToggleGroupItem } from '@parasolui/ui/toggle-group'
	import Compare from '../../example/Compare.svelte'

	const OPTIONS = ['Left', 'Center', 'Right']
	let loose = $state('Left')
	let grouped = $state('Left')
</script>

<Compare dontNote="Click Before, then Tab through. One choice costs three Tab stops, and the arrow keys do nothing." okNote="Click Before, then Tab. The group is one stop: ← → move inside it, Home and End jump to the ends, and the next Tab lands on After.">
	{#snippet dont()}
		<div class="strip">
			<Button size="sm" variant="ghost">Before</Button>
			<div class="group" role="group" aria-label="Align (separate buttons)">
				{#each OPTIONS as option (option)}
					<Button size="sm" variant={option === loose ? 'secondary' : 'ghost'} aria-pressed={option === loose} onclick={() => (loose = option)}>{option}</Button>
				{/each}
			</div>
			<Button size="sm" variant="ghost">After</Button>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="strip">
			<Button size="sm" variant="ghost">Before</Button>
			<ToggleGroup type="single" size="sm" bind:value={grouped} aria-label="Align">
				{#each OPTIONS as option (option)}
					<ToggleGroupItem value={option}>{option}</ToggleGroupItem>
				{/each}
			</ToggleGroup>
			<Button size="sm" variant="ghost">After</Button>
		</div>
	{/snippet}
</Compare>

<style>
	.strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--parasol-space-2);
	}
	.group {
		display: flex;
	}
</style>
