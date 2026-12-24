<!--
  The workspace switcher at the foot of a demo's sidebar, as Notion's, Linear's and Slack's: the
  person's picture and the workspace's name, and a menu of the workspaces with the open one checked.
  A demo has one workspace, so there's nothing else to pick.
-->
<script lang="ts">
	import { SidebarItem } from '@parasolui/ui/desktop'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { avatarOf } from './people'
	import type { Workspace } from './workspace'

	let { workspace, testid }: { workspace: Workspace; testid: string } = $props()
	const src = $derived(avatarOf(workspace.person) ?? '')
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<SidebarItem {...props} icon={{ type: 'picture', src }} label={workspace.name} push={false} class="demo-workspace" data-testid="{testid}-workspace">
				{#snippet trailing()}<ParasolIcon name="lucide:chevrons-up-down" class="size-3.5 text-subtle-foreground" />{/snippet}
			</SidebarItem>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content side="top" align="start" class="min-w-56">
		<DropdownMenu.Label>{workspace.email}</DropdownMenu.Label>
		<DropdownMenu.RadioGroup value={workspace.name}>
			<DropdownMenu.RadioItem value={workspace.name}>
				<img class="demo-workspace-picture" {src} alt="" />{workspace.name}
			</DropdownMenu.RadioItem>
		</DropdownMenu.RadioGroup>
	</DropdownMenu.Content>
</DropdownMenu.Root>

<style>
	/* A face needs more room than a line icon: larger, centered on the icons' column. */
	:global(.demo-workspace > .parasol-sidebar-icon) {
		width: var(--parasol-space-5) !important;
		height: var(--parasol-space-5) !important;
		margin-inline: calc(-1 * var(--parasol-space-0-5));
		border-radius: var(--parasol-radius-4);
		overflow: hidden;
	}
	.demo-workspace-picture {
		width: var(--parasol-space-5);
		height: var(--parasol-space-5);
		border-radius: var(--parasol-radius-4);
		object-fit: cover;
	}
</style>
