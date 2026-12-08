<script lang="ts">
	import { Sidebar, SidebarItem, SidebarSection, SplitPane } from '@parasolui/ui/desktop'

	let size = $state(180)
	let endWidth = $state(0)
	let view = $state('Inbox')
	let open = $state(true)
</script>

<div class="flex flex-col gap-2">
	<div class="flex h-40 overflow-hidden rounded-lg border border-border">
		<SplitPane bind:size bind:open collapsible defaultSize={180} min={120} max={300} endMin={140} label="Start pane width">
			{#snippet start()}
				<!-- A Sidebar in the start pane leaves its own edge to the divider: one line, not two (rule 106). -->
				<Sidebar title="Mail" label="Start pane">
					<SidebarSection label="Library">
						{#each ['Inbox', 'Sent'] as item (item)}
							<SidebarItem label={item} active={view === item} onclick={() => (view = item)} />
						{/each}
					</SidebarSection>
				</Sidebar>
			{/snippet}
			{#snippet end()}
				<div class="flex min-h-0 flex-1 flex-col gap-1 p-3" bind:clientWidth={endWidth}>
					<span class="font-medium">End pane</span>
					<span class="text-label text-muted-foreground tabular-nums">{open ? `Start pane ${size}px wide (min 120, max 300)` : 'Start pane hidden'}</span>
					<span class="text-label text-muted-foreground tabular-nums">{endWidth}px wide</span>
					<span class="text-label text-muted-foreground">keeps 140</span>
				</div>
			{/snippet}
		</SplitPane>
	</div>
	<p class="text-label text-muted-foreground">Drag the line between the panes, or Tab to it and press ← →, Shift with an arrow, Home or End. Double-click it to go back to 180. A drag that ends near 180 lands on it. Drag it far to the left to hide the start pane; drag it out, double-click it or press Enter to bring the pane back.</p>
</div>
