<!-- Empty: the extension's small empty block, default and sm, with an action. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Empty } from '@parasolui/ui/empty'

	let added = $state(0)
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-3">
		<div class="min-w-52 flex-1 rounded-lg border border-border bg-card">
			<Empty icon="lucide:highlighter" title="No highlights yet" description="Select text on a page and press Highlight.">
				{#snippet actions()}<Button size="sm" variant="outline" onclick={() => added++}>Add a note</Button>{/snippet}
			</Empty>
		</div>
		<div class="min-w-52 flex-1 rounded-lg border border-border bg-card">
			<Empty size="sm" description="No matching pages" />
		</div>
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">Left: the default size with an icon, a title, help and an action. Right: <code>size="sm"</code>, a bare line for a list’s width. {added ? `Notes added: ${added}.` : ''}</p>
</div>
