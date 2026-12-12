<!--
  The Notes demo's Settings (⌘,): General (the Headings pane, and the data: Export, Reset) and
  Appearance (the theme). The kit's SettingsDialog, a column of SettingRows on each page.
-->
<script lang="ts" module>
	import type { SettingsPage } from '@parasolui/ui/desktop'

	/** Settings' pages: the dialog's list, and in the palette as "<Page> settings". */
	export const SETTINGS_PAGES: SettingsPage[] = [
		{ id: 'general', label: 'General', icon: 'lucide:settings', keywords: ['Headings', 'Export data', 'Reset to sample data', 'Download', 'seed.json'] },
		{ id: 'appearance', label: 'Appearance', icon: 'lucide:palette', keywords: ['Theme', 'Dark mode', 'Light mode', 'System'] },
	]
</script>

<script lang="ts">
	import { SettingRow, SettingsDialog } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { Switch } from '@parasolui/ui/switch'
	import * as Select from '@parasolui/ui/select'
	import { revealTheme } from '@parasolui/ui/motion'
	import { themeGroups, themeLabel, type ThemeChoice } from '@parasolui/ui/theme'
	import { theme } from './theme.svelte'

	let {
		open = $bindable(false),
		page = $bindable(null),
		headings,
		phone,
		onheadings,
		onexport,
		onreset,
	}: {
		open?: boolean
		page?: string | null
		/** Whether the Headings pane shows beside the page. */
		headings: boolean
		/** A phone shows one pane at a time: headings open from the note's bar there. */
		phone: boolean
		onheadings: (show: boolean) => void
		onexport: () => void
		onreset: () => void
	} = $props()

	// The theme's choices, as the kit's Appearance page lists them: System, then each group.
	const CHOICES: { id: string; label?: string; choices: ThemeChoice[] }[] = [{ id: 'system', choices: ['system'] }, ...themeGroups.map((g) => ({ id: g.id, label: g.label, choices: g.themes as ThemeChoice[] }))]
	let trigger = $state<HTMLElement | null>(null)
	function setTheme(v: string) {
		if (!v || v === theme.choice) return
		void revealTheme(() => theme.set(v as ThemeChoice), { from: trigger })
	}
</script>

<SettingsDialog bind:open bind:page pages={SETTINGS_PAGES}>
	{#snippet content(p)}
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
		{:else if p.id === 'appearance'}
			<SettingRow label="Theme" description="System follows your computer’s light or dark mode.">
				<Select.Root type="single" value={theme.choice} onValueChange={setTheme}>
					<Select.Trigger size="sm" aria-label="Theme" bind:ref={trigger} data-testid="notes-setting-theme">{themeLabel(theme.choice)}</Select.Trigger>
					<Select.Content align="end">
						{#each CHOICES as g (g.id)}
							<Select.Group>
								{#if g.label}<Select.GroupHeading>{g.label}</Select.GroupHeading>{/if}
								{#each g.choices as c (c)}<Select.Item value={c} label={themeLabel(c)} />{/each}
							</Select.Group>
						{/each}
					</Select.Content>
				</Select.Root>
			</SettingRow>
		{/if}
	{/snippet}
</SettingsDialog>

<style>
	/* A group's heading, as the kit's Appearance page draws its own. */
	.notes-settings-heading {
		margin: var(--parasol-space-6) 0 0;
		font-size: var(--parasol-type-caption);
		font-weight: var(--parasol-font-weight-semibold);
		color: var(--subtle-foreground);
	}
</style>
