<script lang="ts">
	import { ViewHost, MemorySource, type SavedViews } from '@parasolui/views'
	import { makeView } from '@parasolui/views/core'
	import { FIELDS, sampleRows } from '@parasolui/views/sample'

	const source = new MemorySource(FIELDS, sampleRows())
	const shown = (ids: string[]) => FIELDS.map((f) => ({ id: f.id, hidden: !ids.includes(f.id) || undefined }))
	const VIEWS = $state([
		makeView(FIELDS, { id: 'table', name: 'Table', kind: 'table', fields: shown(['feature', 'area', 'status', 'priority', 'effort', 'added', 'tested']) }),
		makeView(FIELDS, { id: 'board', name: 'Board', kind: 'board', group: { field: 'status', collapsed: [] }, fields: shown(['feature', 'picture', 'area', 'priority']) }),
		makeView(FIELDS, { id: 'gallery', name: 'Gallery', kind: 'gallery', fields: shown(['feature', 'picture', 'area', 'status']) }),
		makeView(FIELDS, { id: 'list', name: 'List', kind: 'list', fields: shown(['feature', 'area', 'status', 'added']) }),
	])
	let current = $state('table')
	const views: SavedViews = { all: VIEWS, select: (id) => (current = id) }
</script>

<div class="flex min-h-0 min-w-0 flex-1 flex-col">
	<ViewHost {source} view={VIEWS.find((v) => v.id === current)!} {views} history="none" />
</div>
