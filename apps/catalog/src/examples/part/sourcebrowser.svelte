<!-- SourceBrowser: the base IconPicker and PicturePicker are built on. Here it browses two icon sources as named cards, three to a row: the catalog's own artworks (400 pictures, a page of 96 at a time as you scroll) and Lucide. The rail names its sources where the browser is wide enough (from 26rem), and only shows icons below that. Its Upload takes several pictures at once (`onfiles`, up to 10). -->
<script lang="ts">
	import { Icon } from '@parasolui/ui/icon-picker'
	import { lucideIcons, type IconItem } from '@parasolui/ui/icon-value'
	import { SourceBrowser } from '@parasolui/ui/source-browser'
	import { artworkIcons } from '../../museum-icons'

	const sources = [artworkIcons, lucideIcons(() => import('@iconify-json/lucide/icons.json'))]
	let picked = $state<IconItem | null>(null)
	let uploaded = $state('')
	const upload = {
		about: 'PNG, JPEG or SVG, up to 10 at once',
		rule: { kinds: ['image', 'svg'] as const, maxFiles: 10 },
		onfiles: (files: File[]) => (uploaded = files.map((f) => f.name).join(', ')),
	}
</script>

<div class="flex flex-col gap-3">
	<div class="h-[24rem] w-[32rem] max-w-full overflow-hidden rounded-lg border border-border bg-popover">
		<SourceBrowser
			{sources}
			{upload}
			railLabel="Where it comes from"
			label="Pick one"
			noun={['result', 'results']}
			key={(it) => it.label}
			name={(it) => it.label}
			chosen={picked?.label ?? null}
			onpick={(it) => (picked = it)}
			columns={3}
			aspect={1.25}
			gap={4}
			tooltips={false}
			autofocus={false}>
			{#snippet tile(it)}
				<span class="flex w-full min-w-0 flex-col items-center gap-1 px-1">
					<Icon value={it.value} size="2.5rem" />
					<span class="w-full truncate text-center text-label text-muted-foreground">{it.label}</span>
				</span>
			{/snippet}
		</SourceBrowser>
	</div>
	<p class="m-0 flex items-center gap-2 text-label text-muted-foreground" aria-live="polite" data-testid="source-picked">
		<Icon value={picked?.value ?? null} size="1.25rem" />Picked: {picked?.label ?? 'nothing yet'}{#if uploaded}. Uploaded: {uploaded}{/if}
	</p>
</div>
