<!-- Rule 11: sparkles on things no AI does, and the wand for what is filled in from the page. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'
</script>

<Compare dontNote="Sparkles on everything. Nothing tells you which of these sends your text to an AI model." okNote="The wand marks what is filled in from the page. Sparkles is left for the one action an AI model does.">
	{#snippet dont()}
		<div class="set">
			<Button size="sm" variant="secondary"><ParasolIcon name="lucide:sparkles" />From the page</Button>
			<Button size="sm" variant="secondary"><ParasolIcon name="lucide:sparkles" />Autofill</Button>
			<Button size="sm" variant="secondary"><ParasolIcon name="lucide:sparkles" />Summarize with AI</Button>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="set">
			<Button size="sm" variant="secondary"><ParasolIcon name="lucide:wand-2" />From the page</Button>
			<Button size="sm" variant="secondary"><ParasolIcon name="lucide:wand-2" />Autofill</Button>
			<Button size="sm" variant="secondary"><ParasolIcon name="lucide:sparkles" />Summarize with AI</Button>
		</div>
	{/snippet}
</Compare>

<style>
	.set {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--parasol-space-2);
	}
</style>
