<!--
  Rule 50: a small Settings page built twice. One hand-builds the sidebar button, the setting and
  the picture choice; the other takes them from the kit (PageHeader onmenu, SettingRow, Tile).
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { PageHeader, Prose, SettingRow, Tile } from '@parasolui/ui/desktop'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import type { IconName } from '@parasolui/ui/icon'
	import { Switch } from '@parasolui/ui/switch'
	import Compare from '../../example/Compare.svelte'

	type Theme = 'light' | 'dark' | 'system'
	const THEMES: { value: Theme; name: string; icon: IconName }[] = [
		{ value: 'light', name: 'Light', icon: 'lucide:sun' },
		{ value: 'dark', name: 'Dark', icon: 'lucide:moon' },
		{ value: 'system', name: 'System', icon: 'lucide:monitor' },
	]
	let theme = $state<Theme>('light')
	let numbers = $state(true)
	/** Which page's sidebar button was pressed last. */
	let drawer = $state<'hand' | 'kit' | null>(null)
</script>

<Compare dontNote="Point at the header button: it has its own icon and name, and no tooltip. “Line numbers” is a span, so nothing ties it to its switch. The themes are buttons in a row." okNote="onmenu draws the kit’s sidebar button, with its “Sidebar” tooltip and name. SettingRow names its control and keeps one row height. Each theme is a Tile, and the chosen one keeps its fill.">
	{#snippet dont()}
		<div class="page">
			<PageHeader compact level={2} title="Settings">
				{#snippet leading()}
					<Button variant="ghost" size="icon-sm" aria-label="Menu" onclick={() => (drawer = 'hand')}><ParasolIcon name="lucide:list" class="size-4" /></Button>
				{/snippet}
			</PageHeader>
			<div class="body">
				<div class="loose"><span>Line numbers</span><Switch bind:checked={numbers} aria-label="Line numbers" /></div>
				<div class="picks">
					{#each THEMES as t (t.value)}
						<Button variant={theme === t.value ? 'secondary' : 'ghost'} size="sm" aria-pressed={theme === t.value} onclick={() => (theme = t.value)}><ParasolIcon name={t.icon} class="size-4" />{t.name}</Button>
					{/each}
				</div>
				{#if drawer === 'hand'}<Prose tone="muted">The page opens its sidebar drawer here.</Prose>{/if}
			</div>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="page">
			<PageHeader compact level={2} title="Settings" onmenu={() => (drawer = 'kit')} />
			<div class="body">
				<SettingRow label="Line numbers"><Switch bind:checked={numbers} aria-label="Line numbers" /></SettingRow>
				<div class="tiles" role="group" aria-label="Theme">
					{#each THEMES as t (t.value)}
						<Tile name={t.name} selected={theme === t.value} onclick={() => (theme = t.value)}>
							{#snippet media()}<ParasolIcon name={t.icon} class="size-6" />{/snippet}
						</Tile>
					{/each}
				</div>
				{#if drawer === 'kit'}<Prose tone="muted">The page opens its sidebar drawer here.</Prose>{/if}
			</div>
		</div>
	{/snippet}
</Compare>

<style>
	.page {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border-radius: var(--parasol-radius-6);
		box-shadow: 0 0 0 1px var(--border);
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-2) var(--parasol-inset) var(--parasol-space-3);
	}
	.loose {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
		min-height: var(--parasol-finger, 0px);
	}
	.picks,
	.tiles {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-1);
	}
</style>
