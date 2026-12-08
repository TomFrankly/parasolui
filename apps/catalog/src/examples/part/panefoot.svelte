<!--
  Two panes side by side, each with its bottom bar: a navigator's footer of small buttons and a
  writing pane's status bar. Both are PaneFoot, so their top lines run straight across (rule 90),
  whatever the bars hold.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { PaneFoot, SplitPane, shellTooltip } from '@parasolui/ui/desktop'
</script>

<div class="flex h-56 overflow-hidden rounded-lg border border-border">
	<SplitPane defaultSize={220} min={160} max={320} endMin={200} label="Navigator width">
		{#snippet start()}
			<div class="flex min-h-0 flex-1 flex-col bg-sidebar">
				<p class="m-0 flex-1 p-3 text-label text-muted-foreground">Collections and docs</p>
				<PaneFoot label="Navigator">
					<Button variant="ghost" size="sm"><ParasolIcon name="lucide:palette" class="size-4" />Theme</Button>
					<span class="flex-1"></span>
					<Button variant="ghost" size="icon-sm" aria-label="Command bar" {@attach shellTooltip({ text: 'Command bar' })}><ParasolIcon name="lucide:search" class="size-4" /></Button>
					<Button variant="ghost" size="icon-sm" aria-label="Settings" {@attach shellTooltip({ text: 'Settings' })}><ParasolIcon name="lucide:settings" class="size-4" /></Button>
				</PaneFoot>
			</div>
		{/snippet}
		{#snippet end()}
			<div class="flex min-h-0 flex-1 flex-col">
				<p class="m-0 flex-1 p-3 text-label text-muted-foreground">The writing surface</p>
				<PaneFoot label="Status bar">
					<span class="px-2 tabular-nums">1,204 words</span>
					<Button variant="ghost" size="sm">~5:01 at 240 wpm</Button>
					<span class="flex-1"></span>
					<Button variant="ghost" size="sm"><ParasolIcon name="lucide:timer" class="size-4" />25:00</Button>
				</PaneFoot>
			</div>
		{/snippet}
	</SplitPane>
</div>
