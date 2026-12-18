<!-- PicturePicker: the rail picks Gradients (painted on this device), Wikimedia Commons or the Cleveland Museum of Art; type to search, and the next page loads as you scroll. Each card's ⋯ has Look closer (or arrow to a card and press Space: the lightbox opens and the picker stays), Select, Copy, Download, Open and Open on its source. Upload takes a dropped, chosen or pasted picture (with no onupload here, it's kept in the page as a data URL: a JPG, PNG, WebP or GIF of at most 1 MB, never an SVG); Link takes an https address or a Commons file page. -->
<script lang="ts">
	import { PicturePicker } from '@parasolui/ui/picture-picker'
	import { type Picture } from '@parasolui/ui/picture'

	let picked = $state<Picture | null>(null)
</script>

<div class="flex flex-col gap-3">
	<div class="h-[28rem] w-[22rem] max-w-full overflow-hidden rounded-lg border border-border bg-popover">
		<PicturePicker chosen={picked?.src} onpick={(p) => (picked = p)} onaddsource={() => {}} label="Cover" />
	</div>
	<p class="m-0 text-label text-muted-foreground" aria-live="polite" data-testid="picker-picked" data-src={picked?.src}>Picked: {picked?.title ?? picked?.src ?? 'nothing yet'}</p>
</div>
