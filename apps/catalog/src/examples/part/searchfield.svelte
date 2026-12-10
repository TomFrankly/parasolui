<!-- SearchField filtering a page of settings: no list to drive, only a value. -->
<script lang="ts">
	import { EmptyState, SearchField, SettingRow } from '@parasolui/ui/desktop'
	import { formatOf } from '@parasolui/ui/text'
	import { Switch } from '@parasolui/ui/switch'

	let settings = $state([
		{ label: 'Open links in a new tab', on: true },
		{ label: 'Show line numbers', on: false },
		{ label: 'Reduce motion', on: false },
		{ label: 'Play a sound on capture', on: true },
		{ label: 'Show word count', on: true },
		{ label: 'Sync over mobile data', on: false },
	])
	let query = $state('')
	const q = $derived(query.trim().toLowerCase())
	const shown = $derived(q ? settings.filter((s) => s.label.toLowerCase().includes(q)) : settings)
</script>

<div class="flex flex-col gap-2">
	<div class="flex items-center gap-3">
		<div class="min-w-0 flex-1"><SearchField bind:value={query} placeholder="Find a setting" /></div>
		<span class="count">{q ? formatOf(shown.length, settings.length) : `${settings.length} settings`}</span>
	</div>
	<div class="flex min-h-40 flex-col">
		{#each shown as s (s.label)}
			<SettingRow label={s.label}><Switch bind:checked={s.on} aria-label={s.label} /></SettingRow>
		{:else}
			<EmptyState icon="lucide:search-x" title="No settings match “{query.trim()}”" />
		{/each}
	</div>
	<p class="caption">Type “show” to filter the rows. Esc clears the text. To search a ListPane, use ListSearch instead.</p>
</div>

<style>
	.count {
		flex: none;
		font-size: var(--parasol-type-caption);
		font-variant-numeric: tabular-nums;
		color: var(--subtle-foreground);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
