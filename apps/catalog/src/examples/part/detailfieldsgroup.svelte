<!-- DetailFieldsGroup: two titled DetailFields lists whose labels share one column (the width of "Featured image"), beside the same two lists on their own, where each sizes its labels itself. -->
<script lang="ts">
	import { DetailFields, DetailFieldsGroup, type DetailField } from '@parasolui/ui/desktop'

	const main: DetailField[] = [
		{ label: 'Status', value: 'Published' },
		{ label: 'Date', value: 'May 9, 2026' },
	]
	const summary: DetailField[] = [
		{ label: 'Excerpt', value: 'A short summary of the post.' },
		{ label: 'Featured image', value: 'cover.jpg' },
	]
</script>

<div class="grid max-w-3xl grid-cols-2 gap-8">
	<div>
		<p class="mb-2 text-caption text-muted-foreground">In a group</p>
		<DetailFieldsGroup>
			<DetailFields fields={main} />
			<DetailFields fields={summary} title="Summary" />
		</DetailFieldsGroup>
	</div>
	<div>
		<p class="mb-2 text-caption text-muted-foreground">On their own</p>
		<DetailFields fields={main} />
		<DetailFields fields={summary} title="Summary" />
	</div>
</div>
