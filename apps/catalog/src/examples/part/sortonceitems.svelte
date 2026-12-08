<!--
  A docs sidebar: pages listed by Section, sub-pages nested under their page, in the order they're
  dragged to (no sort: Manual).

  Drag a page onto the middle of another: it becomes that page's last sub-page (the page is
  outlined while you hold it there). Drag it between two pages: it takes their parent, so it moves
  under another page or back to the top level. A page with sub-pages takes them with it, into
  another section too. Each move is one Undo (⌘Z).

  Sort once: a section's ⋯ menu has Sort items, and a page with sub-pages has Sort sub-items in its
  row menu (right-click). Pick an order (or Custom sort…) and the pages take it as their own order;
  the view stays Manual, so they can still be dragged. Sort sub-items too sorts every level under
  them. Add a sort with Sort, then press Sort once in the Sort panel: the sort becomes the order and
  goes.

  New group: after the last section, and in the Group panel. It adds a section, empty, to drag pages
  into. Reorder sections by dragging them in the Group panel.
-->
<script lang="ts">
	import { MemorySource, ViewHost } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'

	const FIELDS: Field[] = [
		{ id: 'title', name: 'Title', type: 'text', primary: true },
		{ id: 'parent', name: 'Parent', type: 'text' },
		{ id: 'section', name: 'Section', type: 'choice', options: [{ id: 'start', label: 'Getting started', hue: 'blue' }, { id: 'guides', label: 'Guides', hue: 'green' }, { id: 'ref', label: 'Reference', hue: 'purple' }] },
		{ id: 'updated', name: 'Updated', type: 'date' },
	]
	const PAGES: [string, string, string, string, string][] = [
		['intro', '', 'start', 'Introduction', '2026-09-02'],
		['install', '', 'start', 'Install', '2026-10-14'],
		['install-mac', 'install', 'start', 'On a Mac', '2026-10-14'],
		['install-win', 'install', 'start', 'On Windows', '2026-08-30'],
		['install-linux', 'install', 'start', 'On Linux', '2026-07-11'],
		['tasks', '', 'guides', 'Tasks', '2026-11-01'],
		['projects', '', 'guides', 'Projects', '2026-06-21'],
		['notes', '', 'guides', 'Notes', '2026-10-03'],
		['api', '', 'ref', 'API', '2026-05-19'],
		['shortcuts', '', 'ref', 'Keyboard shortcuts', '2026-11-20'],
	]
	const source = new MemorySource(
		FIELDS,
		PAGES.map(([id, parent, section, title, updated]) => ({ id, values: { title, parent: parent || null, section, updated } })),
	)
	const view = $state(
		makeView(FIELDS, {
			name: 'Sidebar',
			kind: 'list',
			fields: FIELDS.map((f) => ({ id: f.id, hidden: f.id !== 'title' || undefined })),
			group: { field: 'section', collapsed: [], order: { by: 'manual', keys: ['start', 'guides', 'ref'] } },
			subitems: { field: 'parent' },
			sorts: [],
		}),
	)
</script>

<div class="border-border h-[30rem] overflow-hidden rounded-lg border" data-testid="example-sort-once">
	<ViewHost {source} {view} paneId="example-sort-once" />
</div>
