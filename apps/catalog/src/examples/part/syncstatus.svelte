<script lang="ts" module>
	/** One small app shows the tracker, the pill, the cell marks and the flourish together. */
	export const also = ['part:synctracker', 'part:syncwrites', 'flourish:sync-pill']
</script>

<!--
  A table whose values "save" to a pretend server (about a second each). Change a value: the
  header's pill and the foot's say Saving…, then Saved · just now; the cell dims while it waits and shows a tick for a moment once it's saved.
  Fail saves: the cell gets a red corner, the pill says Couldn't save with Retry, and a toast offers
  Retry and Revert. Offline queues the saves ("Offline · 2 queued") and sends them when switched back.
-->
<script lang="ts">
	import { MemorySource, ViewHost, syncWrites } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'
	import { PageHeader, PaneFoot, SyncStatus } from '@parasolui/ui/desktop'
	import { SyncTracker } from '@parasolui/ui/sync.svelte'
	import { Switch } from '@parasolui/ui/switch'
	import { toaster } from '../../toaster'

	const FIELDS: Field[] = [
		{ id: 'name', name: 'Task', type: 'text', primary: true },
		{ id: 'effort', name: 'Effort', type: 'number', unit: 'h' },
		{ id: 'done', name: 'Done', type: 'checkbox' },
	]
	const ROWS = [
		['Write the release notes', 2],
		['Fix the export button', 1],
		['Review the sign-up flow', 3],
	].map(([name, effort], i) => ({ id: `t${i + 1}`, values: { name, effort } }))

	let offline = $state(false)
	let failing = $state(false)
	const sync = new SyncTracker({ toaster, online: () => !offline })
	$effect(() => () => sync.destroy())

	// The pretend server: a second's wait, then it answers or refuses.
	const server = () =>
		new Promise<void>((resolve, reject) => setTimeout(() => (failing ? reject(new Error('The server didn’t answer (pretend).')) : resolve()), 900))
	const { source } = syncWrites(new MemorySource(FIELDS, ROWS), { sync, save: server })
	const view = $state(makeView(FIELDS, { kind: 'table', name: 'Tasks' }))
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-4 text-label">
		<label class="flex items-center gap-2"><Switch bind:checked={offline} aria-label="Offline" />Offline</label>
		<label class="flex items-center gap-2"><Switch bind:checked={failing} aria-label="Fail saves" />Fail saves</label>
	</div>
	<div class="flex h-80 flex-col overflow-hidden rounded-lg border border-border bg-background">
		<PageHeader title="Tasks" level={2}>
			{#snippet actions()}<SyncStatus {sync} />{/snippet}
		</PageHeader>
		<div class="flex min-h-0 flex-1 flex-col">
			<ViewHost {source} {view} {toaster} />
		</div>
		<PaneFoot label="Status bar">
			<span class="px-2 tabular-nums">3 tasks</span>
			<span class="flex-1"></span>
			<SyncStatus {sync} />
		</PaneFoot>
	</div>
	<p class="m-0 text-label text-muted-foreground">
		Change a value and watch the pill and the cell's tick. Fail saves leaves the value with a red corner, and the message offers Retry and Revert. Offline holds the saves
		and sends them when you switch it back. The real app drops the Offline switch: the tracker follows <code>connection.online</code>.
	</p>
</div>
