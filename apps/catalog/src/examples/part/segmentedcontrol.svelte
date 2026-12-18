<!-- SegmentedControl: every form, labelled. A toolbar steps down through them as it narrows (rule 58). -->
<script lang="ts">
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import type { IconName } from '@parasolui/ui/icon'
	let layout = $state('list')
	const options: { value: string; label: string; icon: IconName; title: string }[] = [
		{ value: 'list', label: 'List', icon: 'lucide:list', title: 'List' },
		{ value: 'table', label: 'Table', icon: 'lucide:table', title: 'Table' },
		{ value: 'board', label: 'Board', icon: 'lucide:layout-list', title: 'Board' },
	]
	let box = $state('inbox')
	// A count follows its option's label, its figures grouped as the locale groups them ("1,065").
	const counted = [
		{ value: 'inbox', label: 'Inbox', count: 4 },
		{ value: 'all', label: 'All', count: 1065 },
	]
</script>

<div class="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-3">
	<span class="cap">Full</span>
	<div><SegmentedControl bind:value={layout} label="Layout" {options} /></div>
	<span class="cap">As tabs</span>
	<div><SegmentedControl bind:value={layout} label="Layout, as tabs" kind="tabs" {options} /></div>
	<span class="cap">Icons only</span>
	<div><SegmentedControl bind:value={layout} label="Layout, icons only" labels="hide" {options} /></div>
	<span class="cap">With counts</span>
	<div><SegmentedControl bind:value={box} label="Mailbox" kind="tabs" options={counted} /></div>
	<span class="cap">Collapsed</span>
	<div><SegmentedControl bind:value={layout} label="Layout, collapsed" collapsed {options} /></div>
</div>
<p class="note">No track: the chosen option is marked by its own fill. A toolbar steps down as it narrows: full, then icons only, then collapsed (rule 58).</p>

<style>
	.cap {
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.note {
		margin: var(--parasol-space-3) 0 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
