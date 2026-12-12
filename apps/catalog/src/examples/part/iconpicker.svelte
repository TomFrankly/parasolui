<!-- IconPicker: the rail picks where icons come from (Recent once you've picked one, Lucide, Tabler, every Iconify set, Emoji, Upload, Link); type to search, arrows move across the grid, Enter picks. Color recolors a Lucide or Tabler icon; Remove clears it. Artworks and Pixel art are the catalog's own sources (src/museum-icons.ts, set in main.ts): an app adds sources like any built-in one, and their 400 pictures load a page at a time as you scroll. Pixel art is drawn without smoothing. Beside it, the simple one: Lucide alone, no rail. -->
<script lang="ts">
	import { Icon, IconPicker } from '@parasolui/ui/icon-picker'
	import { iconLabel, iconSources, lucideIcons, type IconValue } from '@parasolui/ui/icon-value'

	let icon = $state<IconValue | null>({ type: 'icon', name: 'lucide:rocket', color: 'violet' })
	let simple = $state<IconValue | null>(null)
	const sources = iconSources()
	const lucide = lucideIcons(() => import('@iconify-json/lucide/icons.json'))
</script>

<div class="flex flex-wrap items-start gap-6">
	<div class="flex max-w-full flex-col gap-3">
		<div class="h-[24rem] w-[22rem] max-w-full overflow-hidden rounded-lg border border-border bg-popover">
			<IconPicker {sources} value={icon} onpick={(i) => (icon = i)} onremove={() => (icon = null)} label="Page icon" autofocus={false} />
		</div>
		<p class="m-0 flex items-center gap-2 text-label text-muted-foreground" aria-live="polite" data-testid="icon-picked">
			<Icon value={icon} size="1.25rem" />Picked: {icon ? iconLabel(icon) : 'no icon'}
		</p>
	</div>
	<div class="flex max-w-full flex-col gap-3">
		<div class="h-[16rem] w-[16rem] max-w-full overflow-hidden rounded-lg border border-border bg-popover">
			<IconPicker sources={[lucide]} upload={false} link={false} colors={false} value={simple} onpick={(i) => (simple = i)} label="Lucide icon" autofocus={false} data-testid="icon-picker-simple" />
		</div>
		<p class="m-0 flex items-center gap-2 text-label text-muted-foreground" aria-live="polite">
			<Icon value={simple} size="1.25rem" />Picked: {simple ? iconLabel(simple) : 'no icon'}
		</p>
	</div>
</div>
