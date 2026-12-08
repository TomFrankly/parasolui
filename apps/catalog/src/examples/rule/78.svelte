<!-- Rule 78: a data view's table in a pane you can widen. Its text columns grow until the table meets the pane's edge; drag a column's edge and it keeps its width. -->
<script lang="ts">
	import { MemorySource, ViewModel } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'
	import Table from '@parasolui/views/table/Table.svelte'
	import { Slider } from '@parasolui/ui/slider'

	const FIELDS: Field[] = [
		{ id: 'title', name: 'Task', type: 'text', primary: true },
		{ id: 'status', name: 'Status', type: 'choice', options: [{ id: 'todo', label: 'To do', hue: 'gray' }, { id: 'done', label: 'Done', hue: 'green' }] },
		{ id: 'notes', name: 'Notes', type: 'text' },
	]
	const source = new MemorySource(FIELDS, [
		{ id: 'a', values: { title: 'Spike hitboxes half height', status: 'done', notes: 'Shorter than the art' } },
		{ id: 'b', values: { title: 'Pause menu with a controller', status: 'todo', notes: 'Unpause works; moving through it does not' } },
		{ id: 'c', values: { title: 'Easing everywhere', status: 'todo', notes: '' } },
	])
	const view = $state(makeView(FIELDS))
	const vm = new ViewModel(source, view)
	$effect(() => vm.sync())
	let width = $state(720)
</script>

<label class="width">
	<span>Pane width</span>
	<Slider type="single" bind:value={width} min={420} max={1100} step={1} aria-label="Pane width" />
	<span class="tabular-nums">{width}px</span>
</label>
<div class="pane" style:width="{width}px">
	<Table {vm} />
</div>
<p class="mt-2 text-label text-muted-foreground">Widen the pane: Task and Notes grow, Status keeps its width. Drag a column's edge and it stays at that width.</p>

<style>
	.width {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--parasol-space-3);
		margin-bottom: var(--parasol-space-3);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.pane {
		max-width: 100%;
		height: calc(var(--parasol-space-12) * 4);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-6);
		overflow: hidden;
	}
</style>
