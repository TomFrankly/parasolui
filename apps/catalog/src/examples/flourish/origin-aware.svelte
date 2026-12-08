<!-- Grow from the trigger: three kit DropdownMenus anchored at different corners. Built into the menu classes, so there is no off switch. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Switch } from '@parasolui/ui/switch'

	let exaggerate = $state(true)
	// Only for looking: a longer base step, and a start at 60% in place of the kit's 96%. Where
	// the menu grows from is untouched: that is the kit's transform origin, from Bits UI.
	const big = $derived(exaggerate ? 'motion-safe:[--parasol-duration-base:600ms] [--parasol-pop-scale:0.6]' : '')
	const ITEMS = ['Rename', 'Duplicate', 'Move to…', 'Archive']
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={exaggerate} aria-label="Exaggerate" />Exaggerate</label>
	<div class="flex items-center justify-between gap-2">
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}<Button {...props} variant="outline" size="sm">Below, from the left</Button>{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="start" class={big}>
				{#each ITEMS as item (item)}<DropdownMenu.Item>{item}</DropdownMenu.Item>{/each}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}<Button {...props} variant="outline" size="sm">Above</Button>{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content side="top" align="center" class={big}>
				{#each ITEMS as item (item)}<DropdownMenu.Item>{item}</DropdownMenu.Item>{/each}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}<Button {...props} variant="outline" size="icon-sm" aria-label="More"><ParasolIcon name="lucide:ellipsis" class="size-4" /></Button>{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class={big}>
				{#each ITEMS as item (item)}<DropdownMenu.Item>{item}</DropdownMenu.Item>{/each}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</div>
	<p class="caption">
		Open each menu and watch which part of it stays still: the corner or edge nearest its button. This is on in the catalog and can’t be switched off: every
		kit menu sets its transform origin from Bits UI, and no flag reads it. Exaggerate only makes it easier to see, by slowing these menus and
		starting them at 60% in place of the kit’s 96%.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
