<!--
  A bar of buttons, a switcher and a search field. Tab into the bar: ← → move between the buttons,
  Home and End go to the ends, Tab leaves to the switcher (its own stop and arrows) and the field.
  Tab back in and you land on the button you used last. Turn it off to count the Tab stops before.
-->
<script lang="ts">
	import { fitBar } from '@parasolui/ui/fit-bar'
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { SearchField, SegmentedControl, shellTooltip } from '@parasolui/ui/desktop'
	import { rovingToolbar } from '@parasolui/ui/roving-toolbar'
	import { Switch } from '@parasolui/ui/switch'

	let on = $state(true)
	let layout = $state<'list' | 'grid'>('list')
	let query = $state('')
	let used = $state('')
	const tools = [
		{ id: 'bold', icon: 'lucide:bold', label: 'Bold', keys: '⌘B' },
		{ id: 'italic', icon: 'lucide:italic', label: 'Italic', keys: '⌘I' },
		{ id: 'link', icon: 'lucide:link', label: 'Link', keys: '⌘K' },
		{ id: 'comment', icon: 'lucide:message-square', label: 'Comment', keys: '⌥⌘M' },
	]
	let step = $state(0)
</script>

<div class="flex flex-col gap-3">
	<label class="flex items-center gap-2 text-label"><Switch bind:checked={on} aria-label="One Tab stop" />One Tab stop</label>
		<div class="bar" role="toolbar" aria-label="Format" {@attach on ? rovingToolbar() : undefined} {@attach fitBar({ steps: 1, step: () => step, set: (n) => (step = n) })}>
			{#each tools as t (t.id)}
				<Button variant="ghost" size="icon-sm" aria-label={t.label} onclick={() => (used = t.label)} {@attach shellTooltip({ text: t.label, keys: t.keys })}><ParasolIcon name={t.icon} class="size-4" /></Button>
			{/each}
			<SegmentedControl
				label="Layout"
				fit={false}
				collapsed={step >= 1}
				bind:value={layout}
				options={[
					{ value: 'list', label: 'List' },
					{ value: 'grid', label: 'Grid' },
				]} />
			<div class="w-44"><SearchField bind:value={query} placeholder="Find in page" /></div>
			<Button variant="ghost" size="sm" onclick={() => (used = 'Share')}>Share</Button>
		</div>
	<p class="m-0 text-label text-muted-foreground" aria-live="polite">{used ? `Pressed ${used}` : 'Tab in, then use ← → Home End.'}</p>
</div>

<style>
	.bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		padding: var(--parasol-space-1);
		border: 1px solid var(--border-subtle);
		border-radius: var(--parasol-radius-8);
		width: max-content;
		max-width: 100%;
		& > :global(*) {
			flex-shrink: 0;
		}
	}
</style>
