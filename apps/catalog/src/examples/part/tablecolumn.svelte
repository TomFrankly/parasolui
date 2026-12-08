<!-- TableColumn and the helpers DataTable is made of, run on their own: nextSort, sortRows, moveSelection. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { moveSelection, nextSort, sortRows, type TableColumn, type TableSort } from '@parasolui/ui/desktop'
	import Code from '../../example/Code.svelte'

	type File = { name: string; kb: number }
	const files: File[] = [
		{ name: 'notes.md', kb: 12 },
		{ name: 'budget.xlsx', kb: 310 },
		{ name: 'photo.jpg', kb: 2400 },
		{ name: 'cover.png', kb: 96 },
	]
	const columns: TableColumn<File>[] = [
		{ key: 'name', label: 'Name', compare: (a, b) => a.name.localeCompare(b.name) },
		{ key: 'kb', label: 'Size', align: 'end', width: '6rem', compare: (a, b) => a.kb - b.kb },
	]
	const KEYS = [
		{ key: 'ArrowUp', label: '↑' },
		{ key: 'ArrowDown', label: '↓' },
		{ key: 'Home', label: 'Home' },
		{ key: 'End', label: 'End' },
	]

	let sort = $state<TableSort>(null)
	let selected = $state<string | null>(null)
	const sorted = $derived(sortRows(files, columns, sort))

	function move(key: string) {
		const next = moveSelection(sorted.map((f) => f.name), selected, key)
		if (next !== undefined) selected = next
	}

	const code = `import { nextSort, sortRows, moveSelection, type TableColumn, type TableSort } from '@parasolui/ui/desktop'

const columns: TableColumn<File>[] = [
	{ key: 'name', label: 'Name', compare: (a, b) => a.name.localeCompare(b.name) },
	{ key: 'kb', label: 'Size', align: 'end', width: '6rem', compare: (a, b) => a.kb - b.kb },
]
let sort: TableSort = null
sort = nextSort(sort, 'kb') // { key: 'kb', dir: 'asc' }, then 'desc', then null
const sorted = sortRows(files, columns, sort)
selected = moveSelection(sorted.map((f) => f.name), selected, 'ArrowDown') ?? selected`
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-2">
		<span class="name">nextSort</span>
		{#each columns as c (c.key)}
			<Button size="sm" variant="secondary" onclick={() => (sort = nextSort(sort, c.key))}>{c.label}</Button>
		{/each}
		<code class="value">{JSON.stringify(sort)}</code>
	</div>
	<div class="flex flex-wrap items-center gap-2">
		<span class="name">moveSelection</span>
		{#each KEYS as k (k.key)}
			<Button size="sm" variant="secondary" aria-label={k.key} onclick={() => move(k.key)}>{k.label}</Button>
		{/each}
		<code class="value">{JSON.stringify(selected)}</code>
	</div>
	<div class="flex flex-wrap items-center gap-2">
		<span class="name">sortRows</span>
		{#each sorted as f (f.name)}
			<span class="file" data-on={f.name === selected || undefined}>{f.name} <span class="kb">{f.kb} KB</span></span>
		{/each}
	</div>
	<p class="caption">Press a column to step its sort, and a key to move the selection through the sorted rows. From no selection, ↓ and Home pick the first row, ↑ and End the last.</p>
	<Code {code} />
</div>

<style>
	.name {
		font-family: var(--parasol-font-mono);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.value {
		font-family: var(--parasol-font-mono);
		font-size: var(--parasol-type-label);
		user-select: text;
	}
	.file {
		padding: var(--parasol-space-0-5) var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
		font-size: var(--parasol-type-label);
		&[data-on] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
	.kb {
		color: var(--subtle-foreground);
		font-variant-numeric: tabular-nums;
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
