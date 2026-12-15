<!--
  The Notes demo's Settings (⌘,): General (the Headings pane, and the data: Export, Reset), then the
  demos' shared Appearance (DemoSettings: the theme and the look). A column of SettingRows on each page.
-->
<script lang="ts" module>
	import type { SettingsPage } from '@parasolui/ui/desktop'

	/** Notes' own Settings pages, before Appearance: the dialog's list, and in the palette as "<Page> settings". */
	export const SETTINGS_PAGES: SettingsPage[] = [{ id: 'general', label: 'General', icon: 'lucide:settings', keywords: ['Headings', 'Export data', 'Reset to sample data', 'Download', 'seed.json'] }]
</script>

<script lang="ts">
	import { SettingRow } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { Switch } from '@parasolui/ui/switch'
	import DemoSettings from '../shared/DemoSettings.svelte'
	import type { DemoChrome } from '../shared/chrome.svelte'

	let {
		chrome,
		headings,
		phone,
		onheadings,
		onexport,
		onreset,
	}: {
		chrome: DemoChrome
		/** Whether the Headings pane shows beside the page. */
		headings: boolean
		/** A phone shows one pane at a time: headings open from the note's bar there. */
		phone: boolean
		onheadings: (show: boolean) => void
		onexport: () => void
		onreset: () => void
	} = $props()
</script>

<DemoSettings {chrome} {phone}>
	{#snippet page(p)}
		{#if p.id === 'general'}
			<SettingRow label="Show Headings" description="The open note’s headings, in a pane beside the page." disabled={phone} reason="On a phone, Headings opens from the note’s bar.">
				<Switch checked={headings && !phone} disabled={phone} onCheckedChange={(v) => onheadings(v)} aria-label="Show Headings" data-testid="notes-setting-headings" />
			</SettingRow>
			<h2 class="notes-settings-heading">Data</h2>
			<SettingRow label="Export data" description="Downloads every folder and note as seed.json, the file the demo starts from.">
				<Button size="sm" variant="secondary" onclick={onexport} data-testid="notes-export">Export</Button>
			</SettingRow>
			<SettingRow label="Reset to sample data" description="Puts back the notes the demo ships with. You can undo it for a few seconds.">
				<Button size="sm" variant="secondary" onclick={onreset} data-testid="notes-reset">Reset</Button>
			</SettingRow>
		{/if}
	{/snippet}
</DemoSettings>

<style>
	/* A group's heading, as the kit's Appearance page draws its own. */
	.notes-settings-heading {
		margin: var(--parasol-space-6) 0 0;
		font-size: var(--parasol-type-caption);
		font-weight: var(--parasol-font-weight-semibold);
		color: var(--subtle-foreground);
	}
</style>
