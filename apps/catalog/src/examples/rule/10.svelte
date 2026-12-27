<!--
  Rule 10: a hand-built menu whose list scrolls inside the surface's padding, beside the kit
  DropdownMenu, which scrolls as a whole with its side inset between the thumb and the rows.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import Compare from '../../example/Compare.svelte'
	import { press } from '../../press'

	const FONTS = ['Geist', 'Georgia', 'Helvetica', 'Inter', 'Iowan', 'Lora', 'Menlo', 'Merriweather', 'Palatino', 'Roboto', 'Source Serif', 'Times', 'Verdana']
	let picked = $state('Georgia')
	let font = $state('Georgia')
</script>

<Compare
	dontNote="The list scrolls inside the menu’s padding. The thumb sits pushed in from the edge, and the highlighted row runs right up to it."
	okNote="Open the menu and point at a row. The thumb is at the menu’s edge, and the menu’s side inset stays between it and the highlight."
>
	{#snippet dont()}
		<div class="menu">
			<div class="scroll max-h-40" role="listbox" aria-label="Font, scrolling inside the padding">
				{#each FONTS as name (name)}
					<div class="row parasol-focus-inset" role="option" tabindex="0" aria-selected={name === picked} {@attach press(() => (picked = name))}>{name}</div>
				{/each}
			</div>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="spot">
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} variant="secondary" size="sm">Font: {font}<ParasolIcon name="lucide:chevron-down" class="size-4" /></Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content class="max-h-40">
					{#each FONTS as name (name)}
						<DropdownMenu.Item onSelect={() => (font = name)}>{name}</DropdownMenu.Item>
					{/each}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</div>
	{/snippet}
</Compare>

<style>
	.spot {
		display: flex;
		justify-content: center;
	}
	.menu {
		padding: var(--parasol-space-1);
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--shadow-parasol-lg);
	}
	/* Broken: the scroller is inside the padding, and its rows have no inset of their own. */
	.scroll {
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		overscroll-behavior-y: none;
	}
	.row {
		display: flex;
		align-items: center;
		flex: none;
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-label);
		cursor: pointer;
		&:hover:not([aria-selected='true']) {
			background: var(--parasol-tint-hover);
		}
		&[aria-selected='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
</style>
