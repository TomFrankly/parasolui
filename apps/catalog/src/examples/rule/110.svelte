<!-- Rule 110: the sidebar's width can be dragged. Drag its edge, nudge it with the arrow keys on the focused edge, double-click to reset. -->
<script lang="ts">
	import { Sidebar, SidebarItem, SidebarSection } from '@parasolui/ui/desktop'

	let width = $state(208)
</script>

<div class="flex flex-col gap-2">
	<div class="flex h-56 overflow-hidden rounded-lg border border-border">
		<Sidebar title="Chats" label="Resizable sidebar" collapsible={false} bind:width>
			<SidebarSection label="Chats">
				<SidebarItem icon="lucide:message-square-more" label="A chat with a long title that gets cut off" active />
				<SidebarItem icon="lucide:message-square-more" label="Debounce in TypeScript" />
			</SidebarSection>
		</Sidebar>
		<div class="flex-1 p-3 text-label text-muted-foreground tabular-nums">Width: {Math.round(width)} px</div>
	</div>
	<p class="text-label text-muted-foreground">Drag the sidebar’s edge wider to read the long title; double-click the edge to reset.</p>
</div>
