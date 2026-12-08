<!-- Rule 23: the same three icon buttons with the browser's tooltip, and with the kit's. Rest on them, then Tab to them. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'
	import Native from './23.dont.svelte'
</script>

<Compare dontNote="The browser’s own tooltip: its look, its delay, the shortcut typed into the text, and nothing at all when you Tab to a button." okNote="The kit tooltip: 700ms the first time, then at once on the next button; the shortcut as key chips; and it shows on keyboard focus.">
	{#snippet dont()}<Native />{/snippet}
	{#snippet ok()}
		<div class="bar">
			<Button size="icon-sm" variant="ghost" aria-label="Undo" {@attach shellTooltip({ text: 'Undo', keys: '⌘Z' })}><ParasolIcon name="lucide:undo-2" class="size-4" /></Button>
			<Button size="icon-sm" variant="ghost" aria-label="Redo" {@attach shellTooltip({ text: 'Redo', keys: '⇧⌘Z' })}><ParasolIcon name="lucide:redo-2" class="size-4" /></Button>
			<Button size="icon-sm" variant="ghost" aria-label="Pin" {@attach shellTooltip('Pin')}><ParasolIcon name="lucide:pin" class="size-4" /></Button>
		</div>
	{/snippet}
</Compare>

<style>
	.bar {
		display: flex;
		justify-content: center;
		gap: var(--parasol-space-1);
	}
</style>
