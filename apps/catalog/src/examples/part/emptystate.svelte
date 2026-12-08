<!-- EmptyState: centred in a pane, start-aligned in a list column, each with an action. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { EmptyState } from '@parasolui/ui/desktop'

	let said = $state('Press a button in either pane.')
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-3">
		<div class="flex min-h-48 min-w-52 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card">
			<EmptyState icon="lucide:search-x" title="No results" description="Nothing matches “quartz”.">
				{#snippet actions()}<Button size="sm" variant="outline" onclick={() => (said = 'Search cleared.')}>Clear search</Button>{/snippet}
			</EmptyState>
		</div>
		<div class="flex min-h-48 min-w-52 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card">
			<EmptyState align="start" icon="lucide:wifi-off" title="Couldn’t load notes" description="Check the connection and try again.">
				{#snippet actions()}<Button size="sm" onclick={() => (said = 'Trying again.')}>Retry</Button>{/snippet}
			</EmptyState>
		</div>
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">Left: centered, for a pane. Right: <code>align="start"</code>, for a list or a drawer. {said}</p>
</div>
