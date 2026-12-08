<!-- TagPicker: find, pick or add a task's labels. ↑ ↓ move, Enter picks, Backspace takes the last one off. -->
<script lang="ts">
	import { TagPicker, type TagOption } from '@parasolui/ui/tag-picker'
	import { Tag } from '@parasolui/ui/tag'

	let options = $state<TagOption[]>([
		{ id: 'design', label: 'Design', hue: 'teal' },
		{ id: 'bug', label: 'Bug', hue: 'red' },
		{ id: 'docs', label: 'Docs', hue: 'blue' },
		{ id: 'urgent', label: 'Urgent', hue: 'orange' },
		{ id: 'idea', label: 'Idea', hue: 'purple' },
		{ id: 'later', label: 'Later' },
	])
	let picked = $state(['design', 'urgent'])

	function add(label: string) {
		const id = label.toLowerCase()
		options.push({ id, label, hue: 'green' })
		picked.push(id)
	}
</script>

<div class="flex flex-col items-start gap-3">
	<TagPicker class="w-56" label="Labels" multiple {options} bind:value={picked} oncreate={add} />
	<div class="flex min-h-5 flex-wrap gap-1">
		{#each picked as id (id)}
			{@const o = options.find((x) => x.id === id)}
			<Tag label={o?.label ?? id} hue={o?.hue} size="sm" />
		{/each}
	</div>
</div>
