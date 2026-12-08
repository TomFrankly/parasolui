<script lang="ts">
	import { Label } from '@parasolui/ui/label'
	import { Textarea } from '@parasolui/ui/textarea'

	const uid = $props.id()
	let notes = $state('Done when the list keeps its place after a reload.')
	const words = $derived(notes.trim() === '' ? 0 : notes.trim().split(/\s+/).length)
</script>

<div class="flex max-w-sm flex-col gap-3">
	<div class="flex flex-col gap-1.5">
		<Label for="{uid}-notes">Notes</Label>
		<Textarea id="{uid}-notes" bind:value={notes} placeholder="What done looks like, and what is known so far" />
	</div>
	<div class="flex flex-col gap-1.5">
		<Label for="{uid}-log">Log</Label>
		<Textarea id="{uid}-log" value="Imported from the old tracker. It can’t be edited." disabled />
	</div>
	<p class="text-label text-muted-foreground">
		{words} {words === 1 ? 'word' : 'words'}, {notes.length} characters. Add lines to Notes: the field grows with its text. Log is disabled.
	</p>
</div>
