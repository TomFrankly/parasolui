<!-- PaneTabs: a pane's own tabs, every option. Narrow the pane to see "N more" and the scrolling row. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Prose } from '@parasolui/ui/desktop'
	import { Slider } from '@parasolui/ui/slider'
	import { PaneTabs, TabPanel, type PaneTab } from '@parasolui/ui/tab-strip'

	let width = $state(320)
	let fill = $state('details')
	let line = $state('details')
	let scroll = $state('details')
	let bare = $state('details')
	let closed = $state<string[]>([])
	const ALL: PaneTab[] = [
		{ id: 'details', label: 'Details', icon: 'lucide:info' },
		{ id: 'usage', label: 'Usage', icon: 'lucide:gauge' },
		{ id: 'prompt', label: 'Prompt', icon: 'lucide:file-text' },
		{ id: 'history', label: 'History', icon: 'lucide:history' },
		{ id: 'notes', label: 'Notes', icon: 'lucide:notebook-pen', closable: true },
	]
	const items = $derived(ALL.filter((t) => !closed.includes(t.id)))
	function close(id: string) {
		closed = [...closed, id]
	}
</script>

{#snippet pane(name: string, id: string, value: string, bar: import('svelte').Snippet)}
	<div class="pane" style:width="{width}px">
		<div class="bar">{@render bar()}</div>
		<TabPanel tabs={id} {value} class="body">
			<span class="text-label text-muted-foreground">{name}: {ALL.find((t) => t.id === value)?.label}</span>
		</TabPanel>
	</div>
{/snippet}

<div class="flex flex-col gap-4">
	<Slider type="single" bind:value={width} min={160} max={560} step={10} aria-label="Width of the panes" />

	<Prose tone="muted">Fill, no icons, "N more" (the defaults). The chosen tab always shows; folded tabs are in the menu.</Prose>
	{#snippet a()}<PaneTabs id="ex-fill" {items} bind:value={fill} label="Inspector" onclose={close} testid="ex-pane-fill" />{/snippet}
	{@render pane('Fill', 'ex-fill', fill, a)}

	<Prose tone="muted">Underline with icons: a dock's tabs. It breaks rule 6, so only where a pane asks for it.</Prose>
	{#snippet b()}<PaneTabs id="ex-line" {items} bind:value={line} label="Inspector, underline" look="underline" icons onclose={close} testid="ex-pane-line" />{/snippet}
	{@render pane('Underline', 'ex-line', line, b)}

	<Prose tone="muted">Scroll: the row scrolls sideways with a fade on each side that has more, and the next tab peeks (rule 20).</Prose>
	{#snippet c()}<PaneTabs id="ex-scroll" {items} bind:value={scroll} label="Inspector, scrolling" overflow="scroll" onclose={close} testid="ex-pane-scroll" />{/snippet}
	{@render pane('Scroll', 'ex-scroll', scroll, c)}

	<Prose tone="muted">Icons only: a writing app's side pane. Each tab's name is its tooltip and accessible name.</Prose>
	{#snippet d()}<PaneTabs id="ex-icons" items={ALL.slice(0, 3)} bind:value={bare} label="Side pane" icons="only" testid="ex-pane-icons" />{/snippet}
	{@render pane('Icons only', 'ex-icons', bare, d)}

	{#if closed.length}<div><Button size="sm" variant="secondary" onclick={() => (closed = [])}>Bring back Notes</Button></div>{/if}
</div>

<style>
	.pane {
		max-width: 100%;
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
	.pane :global(.body) {
		padding: var(--parasol-space-3);
	}
</style>
