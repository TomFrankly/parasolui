<!--
  A theme's example: a small window drawn in that theme, whatever theme the catalog is in. The
  wrapper carries the theme's own scope class (`.ui-lab-<id>` in @parasolui/tokens), so the kit parts
  inside read that theme's tokens and still work.
-->
<script lang="ts">
	import { themeInfo, type Theme } from '@parasolui/tokens/themes'
	import { Button } from '@parasolui/ui/button'
	import { StatusBadge } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Switch } from '@parasolui/ui/switch'
	import { Tag } from '@parasolui/ui/tag'
	import { press } from '../press'

	let { theme }: { theme: Theme } = $props()
	const ROWS = ['Inbox', 'Drafts', 'Sent', 'Archive']
	let picked = $state('Drafts')
	let on = $state(true)
</script>

<div class="scene grid-cols-[8.5rem_1fr] min-h-52 {theme === 'light' ? 'light-mode' : `ui-lab-${theme}`}" style:color-scheme={themeInfo[theme].scheme}>
	<div class="side" role="listbox" aria-label="Folders">
		{#each ROWS as row (row)}
			<div class="row parasol-focus-inset" role="option" tabindex="0" aria-selected={row === picked} {@attach press(() => (picked = row))}>
				<ParasolIcon name="lucide:folder" class="size-4" />{row}
			</div>
		{/each}
	</div>
	<div class="main">
		<p class="title font-semibold">{picked}</p>
		<p class="body leading-normal">Body text sits on the page, with <span class="muted">muted</span> and <span class="subtle">subtle</span> text beside it and a <span class="link">link</span>.</p>
		<div class="line"><Tag label="Blue" hue="blue" /><Tag label="Green" hue="green" /><Tag label="Pink" hue="pink" /><StatusBadge tone="ok" label="Synced" /><StatusBadge tone="warn" label="Stale" /></div>
		<div class="card">
			<span>Sync this folder</span>
			<Switch bind:checked={on} aria-label="Sync this folder" />
		</div>
		<div class="line"><Button size="sm">Save</Button><Button size="sm" variant="secondary">Cancel</Button><Button size="sm" variant="ghost">Skip</Button></div>
	</div>
</div>

<style>
	.scene {
		display: grid;
		border-radius: var(--parasol-radius-8);
		background: var(--background);
		color: var(--foreground);
		box-shadow: inset 0 0 0 1px var(--border);
		overflow: hidden;
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-0-5);
		padding: var(--parasol-space-2);
		background: var(--sidebar, var(--muted));
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		text-align: start;
		cursor: pointer;
		&:hover:not([aria-selected='true']) {
			background: var(--parasol-tint-hover);
		}
		&[aria-selected='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
	.main {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2-5);
		min-width: 0;
		padding: var(--parasol-space-3) var(--parasol-space-4);
	}
	.title {
		margin: 0;
		font-size: var(--parasol-type-title);
		color: var(--foreground-strong);
	}
	.body {
		margin: 0;
		font-size: var(--parasol-type-body);
	}
	.muted {
		color: var(--muted-foreground);
	}
	.subtle {
		color: var(--subtle-foreground);
	}
	.link {
		color: var(--primary-text);
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--parasol-space-1-5);
	}
	.card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-3);
		padding: var(--parasol-space-2) var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--card);
		color: var(--card-foreground);
		box-shadow: var(--shadow-parasol-sm);
		font-size: var(--parasol-type-body);
	}
</style>
