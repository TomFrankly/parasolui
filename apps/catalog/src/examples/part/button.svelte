<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { shellTooltip } from '@parasolui/ui/desktop'
</script>

<div class="flex flex-wrap items-center gap-2">
	<Button size="sm">Save</Button>
	<Button size="sm" variant="secondary">Cancel</Button>
	<Button size="sm" variant="outline">Outline</Button>
	<Button size="sm" variant="ghost">Ghost</Button>
	<Button size="sm" variant="destructive">Delete</Button>
	<Button size="sm" disabled>Disabled</Button>
	<Button size="icon-sm" variant="ghost" aria-label="Copy" {@attach shellTooltip('Copy')}><ParasolIcon name="lucide:copy" class="size-4" /></Button>
</div>
<div class="mt-3 flex flex-wrap items-center gap-2">
	<Button size="sm" variant="secondary" disabledReason="Connect Notion to export">Export</Button>
	<Button size="icon-sm" variant="ghost" aria-label="Share" disabledReason="Save the page before sharing it" {@attach shellTooltip('Share')}><ParasolIcon name="lucide:share" class="size-4" /></Button>
	<Button size="sm" status="pending" pendingLabel="Saving…">Save</Button>
	<Button size="sm" status="done" doneLabel="Saved">Save</Button>
	<Button size="sm" status="error">Save</Button>
	<Button size="sm" variant="destructive" holdToConfirm>Hold to delete</Button>
</div>
<p class="mt-2 mb-0 text-label text-muted-foreground">
	Second row: <code>disabledReason</code> (hover or Tab to it for the reason), <code>status</code> pending, done and error (the button
	keeps its width), and <code>holdToConfirm</code>.
</p>
{#each ['xs', 'sm', 'default', 'lg'] as const as size (size)}
	<div class="mt-3 flex flex-wrap items-center gap-2" data-pill-row={size}>
		<Button {size}>Approve</Button>
		<Button {size}><ParasolIcon name="lucide:check" data-icon="inline-start" />Approve</Button>
		<Button {size} variant="outline">Options<ParasolIcon name="lucide:chevron-down" data-icon="inline-end" /></Button>
		<Button {size} variant="ghost"><ParasolIcon name="lucide:plus" data-icon="inline-start" />Ghost</Button>
	</div>
{/each}
<p class="mt-2 mb-0 text-label text-muted-foreground">
	Sizes xs, sm, default and lg. On a pill the side with an icon is as wide as the gap above and below the icon, so the icon sits in the
	middle of the round end; the text side adds back the width the round end takes away (<code>--parasol-pill-edge</code>).
</p>
