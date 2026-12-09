<!-- TableOfContentsMenu: a page's ⋯ menu with the Table of contents choice. It changes the catalog's own setting, so pages follow it. -->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { TableOfContentsMenu, tocSetting } from '@parasolui/ui/table-of-contents'
	import { shellTooltip } from '@parasolui/ui/desktop'
</script>

<div class="flex items-center gap-3">
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<Button {...props} variant="ghost" size="icon-sm" aria-label="More" {@attach shellTooltip({ text: 'More' })}><ParasolIcon name="lucide:ellipsis" /></Button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="start" class="min-w-56">
			<DropdownMenu.Item><ParasolIcon name="lucide:copy-plus" />Duplicate</DropdownMenu.Item>
			<DropdownMenu.Separator />
			<TableOfContentsMenu />
		</DropdownMenu.Content>
	</DropdownMenu.Root>
	<span class="text-muted-foreground">Pages show it: {tocSetting.placement === 'off' ? 'Off' : tocSetting.placement === 'left' ? 'Left' : 'Right'}</span>
</div>
