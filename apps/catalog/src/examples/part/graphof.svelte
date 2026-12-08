<!--
  A graph view: a game's levels as an unlock map. Each level's After property names the levels
  that open it, so an arrow runs from each of those to it, and the levels sit in columns by how
  far along they are. Drag a card to move it (⌘Z puts it back; Layout settings → Tidy up puts
  them all back). Drag from the dot on a card's right edge onto another card to make that one
  come after it; click an arrow and press Delete to take the link out. Read-only shows the same
  map with no linking.
-->
<script lang="ts">
	import { MemorySource, ViewHost } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'
	import { Label } from '@parasolui/ui/label'
	import { Switch } from '@parasolui/ui/switch'

	const uid = $props.id()
	const FIELDS: Field[] = [
		{ id: 'name', name: 'Level', type: 'text', primary: true },
		{ id: 'after', name: 'After', type: 'ref', many: true, refKinds: ['level'] },
		{ id: 'floors', name: 'Floors', type: 'number' },
		{
			id: 'world',
			name: 'World',
			type: 'choice',
			options: [
				{ id: 'city', label: 'City', hue: 'blue' },
				{ id: 'works', label: 'Works', hue: 'orange' },
				{ id: 'stage', label: 'Stage', hue: 'violet' },
			],
		},
	]
	// A level: its id, name, world, floors, and the levels it opens after.
	const LEVELS: [string, string, string, number, string[]][] = [
		['concourse', 'Concourse', 'city', 6, []],
		['motion', 'Motion', 'works', 6, ['concourse']],
		['crates', 'Crates', 'works', 3, ['concourse']],
		['rooftops', 'Rooftops', 'city', 4, ['concourse']],
		['theatre', 'Theater', 'stage', 5, ['motion', 'crates']],
		['finale', 'Finale', 'stage', 1, ['theatre', 'rooftops']],
		['sandbox', 'Sandbox', 'city', 2, []],
	]
	const rows = () => LEVELS.map(([id, name, world, floors, after]) => ({ id, values: { name, world, floors, after: after.map((a) => `level:${a}`) } }))
	const editable = new MemorySource(FIELDS, rows())
	const fixed = new MemorySource(FIELDS, rows())
	fixed.can.edit = false
	fixed.can.addRow = false

	const view = $state(makeView(FIELDS, { name: 'Unlock map', kind: 'graph' }))
	view.graph = { field: 'after' }
	// The arrows say what After holds, so the cards leave it out.
	for (const f of view.fields) if (f.id === 'after') f.hidden = true
	let readOnly = $state(false)
</script>

<div class="demo">
	<div class="bar">
		<Switch id="{uid}-ro" bind:checked={readOnly} data-testid="graph-read-only" />
		<Label for="{uid}-ro">Read-only</Label>
	</div>
	<div class="view" data-testid="graph-example">
		{#key readOnly}
			<ViewHost source={readOnly ? fixed : editable} {view} paneId="example-graph" />
		{/key}
	</div>
</div>

<style>
	.demo {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
	}
	.view {
		height: calc(var(--parasol-space-12) * 14);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		overflow: hidden;
	}
</style>
