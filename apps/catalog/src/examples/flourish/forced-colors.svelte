<!-- Forced colours: the real block from the tokens build, on a box painted the way Windows contrast themes paint it. -->
<script lang="ts">
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { RecordCard } from '@parasolui/ui/record-card'
	import { Switch } from '@parasolui/ui/switch'
	import { Tabs, TabsList, TabsTrigger } from '@parasolui/ui/tabs'
	import { forcedColorsCss } from '../../../../../packages/tokens/build/css'

	// The block as tokens.css ships it, without its media query (a page can't turn forced colours on), kept to this
	// box. Forced colours repaint every fill as Canvas and drop shadows; the first rule does that here.
	const inner = forcedColorsCss().replace(/^[\s\S]*?@media \(forced-colors: active\) \{/, '').replace(/\}\s*$/, '')
	const REPAINT = `@scope ([data-flourish-scene='forced-colors']) {
		:scope, :scope * { background: Canvas !important; color: CanvasText !important; border-color: CanvasText !important; box-shadow: none !important; }
	}`
	const EDGES = `@scope ([data-flourish-scene='forced-colors']) { ${inner} }`

	let on = $state(true)
	let view = $state('board')
	let card = $state('brief')
	$effect(() => {
		const style = document.createElement('style')
		style.textContent = on ? REPAINT + EDGES : REPAINT
		document.head.append(style)
		return () => style.remove()
	})
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={on} aria-label="Edges for forced colors" />Edges for forced colors</label>
	<div class="scene rounded-lg border border-border p-3" data-flourish-scene="forced-colors">
		<SegmentedControl
			bind:value={view}
			label="Layout"
			options={[
				{ value: 'table', label: 'Table' },
				{ value: 'board', label: 'Board' },
				{ value: 'list', label: 'List' },
			]}
		/>
		<Tabs value="content">
			<TabsList>
				<TabsTrigger value="properties">Properties</TabsTrigger>
				<TabsTrigger value="content">Content</TabsTrigger>
			</TabsList>
		</Tabs>
		<div class="rows" role="listbox" aria-label="Pages">
			{#each [['a', 'Roadmap'], ['b', 'Launch plan'], ['c', 'Notes']] as [id, name] (id)}
				<div class="row" role="option" aria-selected={id === 'b'}>{name}</div>
			{/each}
		</div>
		<div class="cards">
			<RecordCard title="Write the brief" selected={card === 'brief'} role="option" onclick={() => (card = 'brief')} />
			<RecordCard title="Launch checklist" selected={card === 'launch'} role="option" onclick={() => (card = 'launch')} />
		</div>
	</div>
	<p class="caption">
		Windows contrast themes repaint every fill in one background color and drop shadows, so a chosen segment, tab, row or card
		looks like the rest. The kit draws an edge in the system's Highlight color on whatever is selected, a thin one on a hovered or
		highlighted item, and outlines menus, popovers, dialogs and toasts. The box is painted the way forced colors paint it; off shows it without those edges.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.scene {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--parasol-space-3);
		font-size: var(--parasol-type-body);
	}
	.rows {
		display: flex;
		flex-direction: column;
		align-self: stretch;
	}
	.row {
		padding: var(--parasol-space-1) var(--parasol-space-2);
		border-radius: var(--parasol-radius-4);
		&[aria-selected='true'] {
			background: var(--parasol-tint-active);
		}
	}
	.cards {
		display: grid;
		align-self: stretch;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--parasol-space-2);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
