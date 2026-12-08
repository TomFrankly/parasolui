<!-- Rule 70: three hand-styled <button>s beside the kit Button. Click, press Tab, and compare the disabled ones. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'
	import Raw from './70.dont.svelte'

	let raw = $state(0)
	let kit = $state(0)
</script>

<Compare dontNote="Raw buttons with their own CSS: a height and a corner no other button has, no focus ring on Tab, and a disabled one that looks live. Clicked {raw} times." okNote="The kit Button with a variant and a size. Tab shows the focus ring, a press sinks, disabled is grayed. Clicked {kit} times.">
	{#snippet dont()}<Raw onsave={() => raw++} />{/snippet}
	{#snippet ok()}
		<div class="set">
			<Button size="sm" onclick={() => kit++}>Save</Button>
			<Button size="sm" variant="secondary" onclick={() => kit++}>Cancel</Button>
			<Button size="sm" variant="secondary" disabled>Disabled</Button>
			<Button size="icon-xs" variant="ghost" aria-label="Copy" onclick={() => kit++} {@attach shellTooltip('Copy')}><ParasolIcon name="lucide:copy" /></Button>
		</div>
	{/snippet}
</Compare>

<style>
	.set {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--parasol-space-2);
	}
</style>
