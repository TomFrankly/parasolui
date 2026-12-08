<script lang="ts">
	import { Checkbox } from '@parasolui/ui/checkbox'
	import { Input } from '@parasolui/ui/input'
	import { Label } from '@parasolui/ui/label'

	const uid = $props.id()
	let title = $state('')
	let pinned = $state(false)
</script>

<div class="flex max-w-sm flex-col gap-3">
	<div class="flex flex-col gap-1.5">
		<Label for="{uid}-title">Title</Label>
		<Input id="{uid}-title" bind:value={title} placeholder="Untitled" />
	</div>
	<div class="flex items-center gap-2">
		<Checkbox id="{uid}-pin" bind:checked={pinned} />
		<Label for="{uid}-pin">Pin to the top</Label>
	</div>
	<div class="flex items-center gap-2">
		<Checkbox id="{uid}-share" disabled />
		<Label for="{uid}-share">Share with the team</Label>
	</div>
	<p class="text-label text-muted-foreground">
		Title: {title || 'empty'}. Pinned: {pinned ? 'yes' : 'no'}. Click a label: its field takes the focus, its box gets ticked. The label after a disabled box dims with it.
	</p>
</div>
