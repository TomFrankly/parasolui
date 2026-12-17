<script lang="ts">
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Sidebar, SidebarItem, SidebarSection, StatusBadge } from '@parasolui/ui/desktop'
	import * as ContextMenu from '@parasolui/ui/context-menu'

	let active = $state('icon')
	let folderOpen = $state(true)
</script>

{#snippet rowMenu(label: string)}
	<ContextMenu.Root>
		<ContextMenu.Grip {label} icon="lucide:ellipsis" />
		<ContextMenu.Content class="min-w-48">
			<ContextMenu.Item><ParasolIcon name="lucide:pencil" />Rename</ContextMenu.Item>
		</ContextMenu.Content>
	</ContextMenu.Root>
{/snippet}

<div class="flex flex-col gap-2">
	<div class="flex h-80 w-fit overflow-hidden rounded-lg border border-border">
		<Sidebar label="Example rows" collapsible={false} title="Rows">
			<SidebarSection>
				<SidebarItem icon="lucide:mail" label="An icon" active={active === 'icon'} onclick={() => (active = 'icon')} />
				<SidebarItem icon="lucide:archive" label="An icon and a count" count={312} active={active === 'count'} onclick={() => (active = 'count')} />
				<SidebarItem hue="violet" label="A hue dot" count="1,204" active={active === 'hue'} onclick={() => (active = 'hue')} />
				<SidebarItem icon="lucide:send" label="A trailing badge" active={active === 'badge'} onclick={() => (active = 'badge')}>
					{#snippet trailing()}<StatusBadge tone="warn" label="2 failed" />{/snippet}
				</SidebarItem>
				<SidebarItem icon="lucide:cloud" label="A trailing icon" title="Offline since 9:40" active={active === 'trail'} onclick={() => (active = 'trail')}>
					{#snippet trailing()}<ParasolIcon name="lucide:wifi-off" class="size-4" />{/snippet}
				</SidebarItem>
				<SidebarItem label="No icon" active={active === 'plain'} onclick={() => (active = 'plain')} />
				<ContextMenu.Root>
					<ContextMenu.Trigger>
						{#snippet child({ props })}
							<SidebarItem {...props} icon="lucide:message-square-more" label="A row menu" active={active === 'menu'} onclick={() => (active = 'menu')}>
								{#snippet menu()}<ContextMenu.Grip label="Row menu" icon="lucide:ellipsis" />{/snippet}
							</SidebarItem>
						{/snippet}
					</ContextMenu.Trigger>
					<ContextMenu.Content class="min-w-48">
						<ContextMenu.Item><ParasolIcon name="lucide:pencil" />Rename</ContextMenu.Item>
						<ContextMenu.Separator />
						<ContextMenu.Item variant="destructive"><ParasolIcon name="lucide:trash-2" />Delete</ContextMenu.Item>
					</ContextMenu.Content>
				</ContextMenu.Root>
				<SidebarItem icon="lucide:folder" label="A folder" bind:expanded={folderOpen}>
					{#snippet menu()}{@render rowMenu('Folder menu')}{/snippet}
					<SidebarItem icon="lucide:file-text" label="A row inside" active={active === 'inside'} onclick={() => (active = 'inside')}>
						{#snippet menu()}{@render rowMenu('Row inside menu')}{/snippet}
					</SidebarItem>
				</SidebarItem>
			</SidebarSection>
		</Sidebar>
	</div>
	<p class="text-label text-muted-foreground">Click a row: the active one takes the tint fill and <code>aria-current="page"</code>. Rest on “A trailing icon” for its <code>title</code> tooltip. “A row menu” shows its ⋯ on hover (the <code>menu</code> snippet), and right-click opens the same menu. Open the ⋯ of “A row inside”: only that row keeps its hover fill, not the folder above it.</p>
</div>
