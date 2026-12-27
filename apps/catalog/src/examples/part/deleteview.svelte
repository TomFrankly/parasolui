<!-- deleteView: a sidebar's list of saved views. Delete one: a toast names it, and Undo puts it back in its place. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import { deleteView, type SavedViews } from '@parasolui/views'
	import { makeView, type Field, type ViewConfig } from '@parasolui/views/core'
	import Code from '../../example/Code.svelte'

	const FIELDS: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }]
	let all = $state<ViewConfig[]>(['All artworks', 'On loan', 'Seen'].map((name) => makeView(FIELDS, { id: name, name })))
	const toaster = createToaster()
	const views: SavedViews = {
		get all() {
			return all
		},
		select: () => {},
		remove: (view) => (all = all.filter((v) => v.id !== view.id)),
		restore: (view, at) => (all = all.toSpliced(at, 0, view)),
	}
</script>

<div class="flex flex-col gap-4">
	<ul class="m-0 flex max-w-xs list-none flex-col p-0" aria-label="Views">
		{#each all as view (view.id)}
			<li class="flex items-center gap-2">
				<span class="flex-1">{view.name}</span>
				<Button size="icon-sm" variant="ghost" aria-label="Delete {view.name}" onclick={() => deleteView(views, view, toaster)} {@attach shellTooltip('Delete')}><ParasolIcon name="lucide:trash-2" /></Button>
			</li>
		{/each}
	</ul>
	<Toaster {toaster} undoKey hotkeys={false} label="Example notifications" />
	<Code
		code={`import { deleteView, type SavedViews } from '@parasolui/views'

const views: SavedViews = {
	get all() { return all },
	select,
	remove: (view) => (all = all.filter((v) => v.id !== view.id)),
	restore: (view, at) => (all = all.toSpliced(at, 0, view)),
}
deleteView(views, view, toaster)`}
	/>
</div>
