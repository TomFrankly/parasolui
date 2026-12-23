<!-- mergeDocs: two versions of one page made one, for an app that syncs pages that aren't open. Type in either version: changes to different blocks are both kept, and where both changed the same text this device's stays and the other is listed under the page. -->
<script lang="ts">
	import { mergeDocs } from '@parasolui/editor/merge'
	import { fromMarkdown, writeMarkdown } from '@parasolui/editor/markdown'
	import { schema } from '@parasolui/editor/schema'
	import { Label } from '@parasolui/ui/label'
	import { Textarea } from '@parasolui/ui/textarea'

	const before = 'Pack the tent.\n\nLeave at nine.\n\nBring water.'
	let mine = $state('Pack the tent and the stove.\n\nLeave at eight.\n\nBring water.')
	let theirs = $state('Pack the tent.\n\nLeave at ten.\n\nBring water.\n\nCall the campsite.')

	const read = (text: string) => fromMarkdown(text, schema)
	const merged = $derived(mergeDocs(read(before), read(mine), read(theirs)))
</script>

<div class="grid max-w-2xl grid-cols-1 gap-4 sm:grid-cols-2">
	<div class="flex flex-col gap-1.5">
		<Label for="merge-mine">This device</Label>
		<Textarea id="merge-mine" rows={6} bind:value={mine} />
	</div>
	<div class="flex flex-col gap-1.5">
		<Label for="merge-theirs">Other device</Label>
		<Textarea id="merge-theirs" rows={6} bind:value={theirs} />
	</div>
	<section class="flex flex-col gap-1.5 text-body" aria-label="Merged page">
		<p class="font-medium">Merged page</p>
		<p class="whitespace-pre-wrap" data-testid="merged">{writeMarkdown(merged.doc)}</p>
	</section>
	<section class="flex flex-col gap-1.5 text-body" aria-label="Conflicts">
		<p class="font-medium">Conflicts</p>
		{#each merged.conflicts as { theirs }, i (i)}
			<p data-testid="conflict">Other device: {theirs.textContent}</p>
		{:else}
			<p class="text-muted-foreground">No conflicts</p>
		{/each}
	</section>
</div>
