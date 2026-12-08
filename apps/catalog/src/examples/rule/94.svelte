<!--
  Rule 94: the same on/off command named for both states ("Toggle captions") and named for what it
  will do now through the action registry's labelNow ("Hide captions" while they show). Press each.
-->
<script lang="ts">
	import { ActionRegistry } from '@parasolui/ui/actions'
	import { Button } from '@parasolui/ui/button'
	import Compare from '../../example/Compare.svelte'

	let shownDont = $state(true)
	let shownOk = $state(true)

	const actions = new ActionRegistry().register({
		id: 'view.captions',
		label: 'Captions on or off',
		labelNow: () => (shownOk ? 'Hide captions' : 'Show captions'),
		run: () => (shownOk = !shownOk),
	})
</script>

<Compare dontNote="The name is the same in both states, so you have to look at the image to know what pressing it will do." okNote="The name says what pressing it does now. Press it: the name changes with the state.">
	{#snippet dont()}
		<div class="col">
			<!-- label-ok: the rule's Don't side shows the both-states name on purpose -->
			<Button size="sm" variant="secondary" onclick={() => (shownDont = !shownDont)}>Toggle captions</Button>
			<p class="picture">{shownDont ? 'Captions show under each picture.' : 'No captions.'}</p>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="col">
			<Button size="sm" variant="secondary" onclick={() => actions.run('view.captions')}>{actions.labelOf('view.captions')}</Button>
			<p class="picture">{shownOk ? 'Captions show under each picture.' : 'No captions.'}</p>
		</div>
	{/snippet}
</Compare>

<style>
	.col {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--parasol-space-2);
	}
	.picture {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
