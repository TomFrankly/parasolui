<!-- tooltips: the app's Show tooltips switch, and a ⋯ whose tip stays away while its menu is open. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { SettingRow, shellTooltip } from '@parasolui/ui/desktop'
	import { tooltips } from '@parasolui/ui/tooltip'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Switch } from '@parasolui/ui/switch'
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-md flex-col">
		<SettingRow label="Show tooltips"><Switch bind:checked={tooltips.enabled} aria-label="Show tooltips" /></SettingRow>
	</div>
	<div class="flex items-center gap-1">
		<Button size="icon-sm" variant="ghost" aria-label="Copy" {@attach shellTooltip('Copy')}><ParasolIcon name="lucide:copy" class="size-4" /></Button>
		<Button size="icon-sm" variant="ghost" aria-label="Search" {@attach shellTooltip({ text: 'Search', keys: '/' })}><ParasolIcon name="lucide:search" class="size-4" /></Button>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button {...props} size="icon-sm" variant="ghost" aria-label="More actions" {@attach shellTooltip('More actions')}><ParasolIcon name="lucide:ellipsis" class="size-4" /></Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content>
				<DropdownMenu.Item>Rename</DropdownMenu.Item>
				<DropdownMenu.Item>Duplicate</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</div>
	<p class="text-label text-muted-foreground">Rest on a button for 700ms; then the others show at once until the pointer has been off them all for 400ms. Open the ⋯ menu: its tip stays away while the menu is open. Switch to another tab and back: nothing shows until you move the pointer.</p>
</div>
