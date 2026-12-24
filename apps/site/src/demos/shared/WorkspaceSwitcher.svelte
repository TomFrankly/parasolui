<!--
  The workspace switcher at the foot of a demo's sidebar, as Notion's, Linear's and Slack's: the
  person's picture and the workspace's name, and a menu of the workspaces with the open one checked.
  A demo has one workspace, so there's nothing else to pick. The menu also credits the pictures' artist.
-->
<script lang="ts">
	import { SidebarItem } from '@parasolui/ui/desktop'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { Icon } from '@parasolui/ui/icon-picker'
	import type { IconValue } from '@parasolui/ui/icon-value'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { avatarOf } from './people'
	import type { Workspace } from './workspace'

	let { workspace, testid }: { workspace: Workspace; testid: string } = $props()
	const picture = $derived<IconValue>({ type: 'picture', src: avatarOf(workspace.person) ?? '' })
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<SidebarItem {...props} icon={picture} label={workspace.name} push={false} class="demo-workspace" data-testid="{testid}-workspace">
				{#snippet trailing()}<ParasolIcon name="lucide:chevrons-up-down" class="size-3.5 text-subtle-foreground" />{/snippet}
			</SidebarItem>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content side="top" align="start" class="min-w-56">
		<DropdownMenu.Label>{workspace.email}</DropdownMenu.Label>
		<DropdownMenu.RadioGroup value={workspace.name}>
			<DropdownMenu.RadioItem value={workspace.name}>
				<span data-menu-icon class="contents"><Icon value={picture} /></span>{workspace.name}
			</DropdownMenu.RadioItem>
		</DropdownMenu.RadioGroup>
		<DropdownMenu.Separator />
		<DropdownMenu.Item>
			{#snippet child({ props })}
				<a {...props} href="https://kenney.nl/assets/monster-builder-pack" target="_blank" rel="noreferrer"><ParasolIcon name="lucide:external-link" />Avatars by Kenney</a>
			{/snippet}
		</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>

<style>
	/* A face needs more room than a line icon: larger, centered on the icons' column. */
	:global(.demo-workspace > .parasol-sidebar-icon) {
		width: var(--parasol-space-5) !important;
		height: var(--parasol-space-5) !important;
		margin-inline: calc(-1 * var(--parasol-space-0-5)); /* edge-ok: the larger picture stays centered on the icons' column */
		border-radius: var(--parasol-radius-4);
		overflow: hidden;
	}
</style>
