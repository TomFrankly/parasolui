<!-- DocTabs: open documents as tabs. Fill (default) and Joined, sharing one set of tabs. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Prose } from '@parasolui/ui/desktop'
	import { DocTabs, TabPanel, reorder, type DocTab } from '@parasolui/ui/tab-strip'

	let next = 5
	let tabs = $state<DocTab[]>([
		{ id: '1', label: 'Inbox', icon: 'lucide:mail', pinned: true },
		{ id: '2', label: 'Launch plan', icon: 'lucide:file-text' },
		{ id: '3', label: 'Meeting notes', icon: 'lucide:file-text', dirty: true },
		{ id: '4', label: 'Reading list', icon: 'lucide:file-text' },
	])
	let value = $state('2')

	function onmove(id: string, to: number) {
		tabs = reorder(
			tabs,
			tabs.findIndex((t) => t.id === id),
			to,
		)
	}
	function onpin(id: string, pinned: boolean) {
		const t = tabs.find((x) => x.id === id)!
		const rest = tabs.filter((x) => x.id !== id)
		const pins = rest.filter((x) => x.pinned)
		tabs = [...pins, { ...t, pinned }, ...rest.filter((x) => !x.pinned)]
	}
	function onadd() {
		const id = String(next++)
		tabs = [...tabs, { id, label: 'Untitled', icon: 'lucide:file-text' }]
		value = id
	}
	const label = $derived(tabs.find((t) => t.id === value)?.label ?? '')
</script>

<div class="flex flex-col gap-4">
	{#each ['fill', 'joined'] as const as variant (variant)}
		<Prose tone="muted">
			{variant === 'fill' ? 'Fill (default): the switchers’ fill in the bar.' : 'Joined: the open tab rises out of a bar of its own as the document’s surface.'}
			Drag or ⌥⇧← → to move, right-click for Close other tabs and Pin, Delete to close.
		</Prose>
		<div class="doc" data-variant={variant}>
			<div class="bar">
				<DocTabs
					id="ex-docs-{variant}"
					items={tabs}
					bind:value
					label="Open documents"
					{variant}
					onclose={(ids) => (tabs = tabs.filter((t) => !ids.includes(t.id)))}
					{onmove}
					{onpin}
					{onadd}
					testid="ex-doc-{variant}" />
			</div>
			<TabPanel tabs="ex-docs-{variant}" {value} class="page">
				<span class="font-medium">{label}</span>
			</TabPanel>
		</div>
	{/each}
	{#if !tabs.length}<div><Button size="sm" variant="secondary" onclick={onadd}>Open a document</Button></div>{/if}
</div>

<style>
	.doc {
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
		overflow: hidden;
	}
	.bar {
		display: flex;
		align-items: center;
		height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
		padding: 0 var(--parasol-space-2);
		border-bottom: 1px solid var(--border);
	}
	[data-variant='joined'] .bar {
		background: var(--sidebar);
		padding: 0;
		border-bottom: 0;
	}
	.doc :global(.page) {
		padding: var(--parasol-space-8) var(--parasol-space-4);
	}
</style>
