<!-- Rule 79: a table of typed records, and under it a read-only table of values calculated from them (CalculatedSource). Change a number above and the totals follow; nothing below can be typed into, added or opened. -->
<script lang="ts">
	import { untrack } from 'svelte'
	import { CalculatedSource, MemorySource, ViewModel } from '@parasolui/views'
	import { makeView, type Choice, type Field } from '@parasolui/views/core'
	import Table from '@parasolui/views/table/Table.svelte'

	const KINDS: Choice[] = [
		{ id: 'explore', label: 'Explore', hue: 'blue' },
		{ id: 'boss', label: 'Boss', hue: 'red' },
	]
	const SHOTS: Field[] = [
		{ id: 'title', name: 'Shot', type: 'text', primary: true },
		{ id: 'context', name: 'Context', type: 'choice', options: KINDS },
		{ id: 'heads', name: 'Heads', type: 'number' },
	]
	const shots = new MemorySource(SHOTS, [
		{ id: 's1', values: { title: 'Rooftops', context: 'explore', heads: 7 } },
		{ id: 's2', values: { title: 'Sewers', context: 'explore', heads: 6.6 } },
		{ id: 's3', values: { title: 'The Giant', context: 'boss', heads: 9.2 } },
	])
	const shotsView = $state(makeView(SHOTS))
	const shotsVm = new ViewModel(shots, shotsView)
	$effect(() => shotsVm.sync())

	// The calculated table: a row per number, a column per context.
	const FIELDS: Field[] = [
		{ id: 'number', name: 'Number', type: 'text', primary: true },
		...[{ id: 'all', label: 'All shots' }, ...KINDS].map((k): Field => ({ id: k.id, name: k.label, type: 'number', computed: `Over ${k.id === 'all' ? 'every shot' : `the ${k.label} shots`} above` })),
	]
	const sums = new CalculatedSource(FIELDS)
	let version = $state(0)
	shots.subscribe?.(() => version++)
	$effect(() => {
		void version
		const by = (k: string) => shots.rows.filter((r) => k === 'all' || shots.cell(r, 'context').value === k).map((r) => Number(shots.cell(r, 'heads').value)).filter(Number.isFinite)
		const row = (id: string, name: string, f: (v: number[]) => number | null) => ({ id, values: { number: name, ...Object.fromEntries(['all', ...KINDS.map((k) => k.id)].map((k) => [k, f(by(k))])) } })
		const rows = [
			row('n', 'Shots', (v) => v.length),
			row('low', 'Fewest heads', (v) => (v.length ? Math.min(...v) : null)),
			row('high', 'Most heads', (v) => (v.length ? Math.max(...v) : null)),
		]
		untrack(() => sums.load(rows))
	})
	const sumsView = $state(makeView(FIELDS))
	const sumsVm = new ViewModel(sums, sumsView)
	$effect(() => sumsVm.sync())
</script>

<p class="mb-2 text-label text-muted-foreground">Typed records</p>
<div class="pane"><Table vm={shotsVm} /></div>
<p class="mt-4 mb-2 text-label text-muted-foreground">Calculated from them: read-only</p>
<div class="pane"><Table vm={sumsVm} /></div>

<style>
	.pane {
		height: calc(var(--parasol-space-12) * 3.5);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-6);
		overflow: hidden;
	}
</style>
