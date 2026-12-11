<!--
  The icon cell: a folder's row showing its icon on a tile of the icon's color, and under it the
  kit's IconPicker, open in place (it is content only, so any box with a height can hold it).
-->
<script lang="ts">
	import { Icon, IconPicker } from '@parasolui/ui/icon-picker'
	import { emoji, iconifySearch, lucideIcons, recentIcons, tablerIcons, type IconSource, type IconValue } from '@parasolui/ui/icon-value'
	import { ShellTooltipHost } from '@parasolui/ui/desktop'

	// The kit's default sources (what a picker shows when the app sets none), given to this picker
	// alone (`sources`), so the app-wide list (`setIconSources`) stays whatever the demos set. Lucide
	// comes from the site's own copy; Tabler, Iconify and Emoji from Iconify's API. Each loads when
	// its tab first shows, never with the page; Iconify searches only once something is typed.
	const sources: IconSource[] = [
		recentIcons,
		lucideIcons(
			() => import('@iconify-json/lucide/icons.json'),
			() => import('@iconify-json/lucide/info.json'),
		),
		tablerIcons(),
		iconifySearch(),
		emoji(),
	]

	let root = $state<HTMLElement | null>(null)
	let icon = $state<IconValue | null>({ type: 'icon', name: 'lucide:book-open', color: 'blue' })
	/** The tile's hue: the icon's color, gray for an uncolored one; no tile for an emoji or a picture. */
	const hue = $derived(icon?.type === 'icon' ? (icon.color ?? 'gray') : null)
	const tiled = $derived<IconValue | null>(icon?.type === 'icon' && hue ? { ...icon, color: hue } : icon)
</script>

<div class="ic" bind:this={root} data-testid="icons-cell">
	<div class="ic-folder" aria-live="polite">
		<span class="ic-tile" style:--ic-tile={hue ? `var(--parasol-hue-${hue}-tint)` : undefined}>
			{#if tiled}<Icon value={tiled} size="1.25rem" />{/if}
		</span>
		<span class="ic-name font-semibold">Reading list</span>
	</div>
	<div class="ic-picker">
		<IconPicker
			{sources}
			value={icon}
			label="Folder icon"
			autofocus={false}
			onpick={(next) => (icon = next)}
			onremove={() => (icon = null)}
			data-testid="icons-picker" />
	</div>
	<ShellTooltipHost {root} />
</div>

<style>
	.ic {
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		min-height: 0;
		background: var(--popover);
		color: var(--popover-foreground);
		font-family: var(--parasol-font-theme, var(--font-sans));
	}
	.ic-folder {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--parasol-space-2-5);
		padding: var(--parasol-space-3);
		border-bottom: 1px solid var(--border);
	}
	.ic-tile {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--parasol-space-9);
		height: var(--parasol-space-9);
		border-radius: var(--parasol-radius-8);
		background: var(--ic-tile, var(--muted));
	}
	.ic-name {
		font-size: var(--parasol-type-title);
	}
	.ic-picker {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
</style>
