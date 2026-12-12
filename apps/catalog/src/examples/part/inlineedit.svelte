<!-- InlineEdit: a name typed where it stands. Rename opens it; Enter or a click away keeps the text, Esc drops it. The quiet look is text you click to type in: no field edge or fill, the caret where you clicked. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { InlineEdit } from '@parasolui/ui/inline-edit'

	let name = $state('Launch plan')
	let editing = $state(false)
	let title = $state('Click anywhere in this title to type in it')
</script>

<div class="flex w-72 max-w-full flex-col gap-4">
	<div class="flex items-center gap-3">
		<div class="min-w-0 flex-1 font-medium">
			<InlineEdit value={name} bind:editing label="Name of the plan" oncommit={(text) => text && (name = text)} />
		</div>
		<Button variant="outline" size="sm" onclick={() => (editing = true)}>Rename</Button>
	</div>
	<div class="min-w-0">
		<InlineEdit look="quiet" value={title} label="Title" oncommit={(text) => text && (title = text)} />
	</div>
</div>
