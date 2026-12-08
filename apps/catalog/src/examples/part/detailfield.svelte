<!-- The DetailField type: every shape a row can take, and the rows they make. -->
<script lang="ts">
	import { DetailFields, type DetailField } from '@parasolui/ui/desktop'
	import Code from '../../example/Code.svelte'

	const fields: DetailField[] = [
		{ label: 'Name', value: 'Mocha' },
		{ label: 'Move', value: 'special-attack', slug: true },
		{ label: 'Size', value: '350 ml', key: 'size-metric' },
		{ label: 'Size', value: '12 oz', key: 'size-us' },
		{ label: 'Due' },
	]

	const CODE = `import { DetailFields, type DetailField } from '@parasolui/ui/desktop'

const fields: DetailField[] = [
	{ label: 'Name', value: 'Mocha' },
	// slug: the value is shown as words
	{ label: 'Move', value: 'special-attack', slug: true },
	// key: tells two rows with one label apart
	{ label: 'Size', value: '350 ml', key: 'size-metric' },
	{ label: 'Size', value: '12 oz', key: 'size-us' },
	// no value: the row shows a dash
	{ label: 'Due' },
]

<DetailFields {fields} title="Properties" />`
</script>

<div class="flex flex-col gap-3">
	<Code code={CODE} />
	<DetailFields {fields} title="Properties" />
	<p class="text-label text-muted-foreground">The five fields above, drawn by DetailFields. Rows are keyed by `key`, or by `label` when there is none.</p>
</div>
