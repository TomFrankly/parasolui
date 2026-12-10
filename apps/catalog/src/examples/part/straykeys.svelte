<!--
  A view embedded in a page that scrolls, as a product page shows a demo: `strayKeys={false}`
  leaves the keys pressed while focus is nowhere to the page, so ↓ and Page Down scroll it and
  `/` does nothing; the view takes the keys once you click or tab into it. `paneId=""` keeps the
  side pane's width for this visit only, out of localStorage. Click the text, press ↓, then click
  a row and press ↓ again.
-->
<script lang="ts">
	import { MemorySource, ViewHost } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'

	const FIELDS: Field[] = [
		{ id: 'name', name: 'Name', type: 'text', primary: true },
		{
			id: 'status',
			name: 'Status',
			type: 'choice',
			options: [
				{ id: 'todo', label: 'Todo', hue: 'gray' },
				{ id: 'doing', label: 'In progress', hue: 'blue' },
				{ id: 'done', label: 'Done', hue: 'green' },
			],
		},
	]
	const TASKS: [string, string][] = [
		['Write the launch post', 'doing'],
		['Record the demo video', 'todo'],
		['Update the pricing page', 'done'],
		['Answer the beta feedback', 'todo'],
	]
	const source = new MemorySource(
		FIELDS,
		TASKS.map(([name, status], i) => ({ id: `t${i + 1}`, values: { name, status } })),
	)
	const view = $state(makeView(FIELDS, { name: 'Tasks', kind: 'list' }))
</script>

<article class="flex h-96 max-w-2xl flex-col gap-4 overflow-auto rounded-lg border p-4" aria-label="A page with a view in it">
	<p>This page scrolls. The view below is one part of it, so the arrow keys scroll the page until you click or tab into the view.</p>
	<div class="h-72 shrink-0 overflow-hidden rounded-lg border" data-testid="embedded-view">
		<ViewHost {source} {view} toolbar="compact" strayKeys={false} paneId="" />
	</div>
	<p>More of the page under the view.</p>
	<p class="h-48 shrink-0 text-muted-foreground">And the end of it.</p>
</article>
