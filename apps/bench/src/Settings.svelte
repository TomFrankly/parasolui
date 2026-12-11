<!--
  The bench's Settings (⌘, or the sidebar's Settings), on the kit's SettingsDialog:

  - Writing: Paper Mode, Hemingway Mode and Focus Mode on every row's page, each a switch that
    shows on an open page at once and is kept in this browser (prefs.svelte.ts).
  - Keyboard shortcuts: the kit's ShortcutSettings over the bench's actions, rebindable.

  Its own chunk: App loads it the first time Settings is opened or its row is pointed at.
-->
<script lang="ts">
	import { SettingsDialog, SettingRow, ShortcutSettings } from '@parasolui/ui/desktop'
	import type { ActionRegistry } from '@parasolui/ui/actions'
	import { Switch } from '@parasolui/ui/switch'
	import { SETTINGS_PAGES, modes } from './prefs.svelte'

	let { open = $bindable(false), page = $bindable(null), actions }: { open?: boolean; page?: string | null; actions: ActionRegistry } = $props()
</script>

<SettingsDialog bind:open bind:page pages={SETTINGS_PAGES}>
	{#snippet content(p)}
		{#if p.id === 'writing'}
			<div data-testid="settings-writing">
				<SettingRow label="Paper Mode" description="Open pages show as a sheet of paper on a desk.">
					<Switch bind:checked={modes.current.paper} aria-label="Paper Mode" data-testid="settings-paper" />
				</SettingRow>
				<SettingRow label="Hemingway Mode" description="On open pages, every paragraph but the one you’re in fades, and the line you’re typing stays at one height.">
					<Switch bind:checked={modes.current.hemingway} aria-label="Hemingway Mode" data-testid="settings-hemingway" />
				</SettingRow>
				<SettingRow label="Focus Mode" description="An open page takes the whole main area and its properties step away. Exit Focus Mode is in its bar.">
					<Switch bind:checked={modes.current.focus} aria-label="Focus Mode" data-testid="settings-focus" />
				</SettingRow>
			</div>
		{:else if p.id === 'shortcuts'}
			<div data-testid="settings-shortcuts"><ShortcutSettings {actions} /></div>
		{/if}
	{/snippet}
</SettingsDialog>
