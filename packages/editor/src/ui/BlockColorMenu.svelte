<!--
  @component
  The block menu's Color submenu, as Notion's: Text color or Background color for the
  menu's blocks, Default and the nine colours. A block has one or the other; picking replaces what
  it had in one step (setBlockColor). The current one has a check.
-->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { COLORS, colorLabel, textColorVar, tintVar, type BlockColor, type ColorName } from '../extensions/color'

	let {
		current,
		onpick,
	}: {
		/** The colour all the menu's blocks have, or null. */
		current: BlockColor | null
		onpick: (color: BlockColor | null) => void
	} = $props()

	const swatches: (ColorName | null)[] = [null, ...COLORS]
	const groups = [
		{ id: 'text', label: 'Text color', value: (c: ColorName) => c as BlockColor },
		{ id: 'background', label: 'Background color', value: (c: ColorName) => `${c}_background` as BlockColor },
	] as const
</script>

<ContextMenu.Sub>
	<ContextMenu.SubTrigger data-testid="block-color"><ParasolIcon name="lucide:palette" />Color</ContextMenu.SubTrigger>
	<ContextMenu.SubContent class="w-52" data-testid="block-color-menu">
		{#each groups as group (group.id)}
			<ContextMenu.Group>
				<ContextMenu.GroupHeading>{group.label}</ContextMenu.GroupHeading>
				{#each swatches as color (color ?? 'default')}
					{@const value = color ? group.value(color) : null}
					{@const now = color ? current === value : group.id === 'text' && current === null}
					<ContextMenu.Item onSelect={() => onpick(value)} data-testid="block-color-{group.id}-{color ?? 'default'}">
						<span
							class={['grid size-4 place-items-center rounded-sm text-caption font-semibold', !color && 'border border-parasol-menu-border']}
							style:color={group.id === 'text' && color ? textColorVar(color) : undefined}
							style:background-color={group.id === 'background' && color ? tintVar(color) : undefined}
							aria-hidden="true">A</span
						>{color ? colorLabel(color) : 'Default'}
						{#if now}<ParasolIcon name="lucide:check" class="ml-auto" aria-label="Now" />{/if}
					</ContextMenu.Item>
				{/each}
			</ContextMenu.Group>
		{/each}
	</ContextMenu.SubContent>
</ContextMenu.Sub>
