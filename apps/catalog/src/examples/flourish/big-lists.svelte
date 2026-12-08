<!--
  Big lists: 2,000 rows, grouped by team. Scroll it, or drag the scrollbar: a popout beside the
  thumb says where you are and in which group, and fades a moment after you stop. Only the rows
  near the screen are drawn, and each group's heading stays at the top while its rows pass.
-->
<script lang="ts">
	import { MemorySource, ViewHost } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'

	const TEAMS = ['Design', 'Engineering', 'Marketing', 'Sales', 'Support']
	const FIELDS: Field[] = [
		{ id: 'name', name: 'Task', type: 'text', primary: true },
		{ id: 'team', name: 'Team', type: 'choice', options: TEAMS.map((t, i) => ({ id: `t${i}`, label: t, hue: (['blue', 'green', 'orange', 'purple', 'teal'] as const)[i] })) },
		{ id: 'effort', name: 'Effort', type: 'number', unit: 'h' },
	]
	const rows = Array.from({ length: 2000 }, (_, i) => ({ id: `r${i}`, values: { name: `Task ${i + 1}`, team: `t${i % TEAMS.length}`, effort: (i * 7) % 13 } }))
	const source = new MemorySource(FIELDS, rows)
	const view = $state(makeView(FIELDS, { kind: 'table', name: 'Tasks' }))
	view.group = { field: 'team', collapsed: [] }
</script>

<div class="flex h-96 flex-col overflow-hidden rounded-lg border border-border bg-background">
	<ViewHost {source} {view} />
</div>
