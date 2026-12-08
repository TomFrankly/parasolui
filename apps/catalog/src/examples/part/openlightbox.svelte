<!-- The lightbox: double-click the picture (or focus it and press ↵) to open it over the window. -->
<script module lang="ts">
	export const also = ['part:lightbox', 'flourish:lightbox']
</script>

<script lang="ts">
	import { lightbox } from '@parasolui/ui/lightbox'
	import { art } from '@parasolui/views/sample/art'

	// A page that isn't on the kit loads the lightbox on its first click: @parasolui/ui/lightbox/standalone.
	async function openAlone(e: MouseEvent) {
		const { openLightbox } = await import('@parasolui/ui/lightbox/standalone')
		openLightbox(e.currentTarget as HTMLImageElement)
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (the picture takes focus so ↵ or Space opens it, as a double-click does) -->
<img class="w-64 rounded-md parasol-focus" src={art('The lightbox', 960, 640)} alt="Soft shapes on a gradient" tabindex="0" {@attach lightbox()} />
<p class="mt-2 text-label text-muted-foreground">Double-click the picture. Scroll to zoom, drag to pan, Esc to close.</p>

<!-- img-ok: a plain page's own picture, as a site that isn't on the kit has it -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (as a plain page would wire it: a click on the picture) -->
<img class="mt-4 w-40 rounded-md" src={art('Loaded on first click', 960, 640)} alt="Soft shapes on another gradient" onclick={openAlone} data-testid="lightbox-standalone" />
<p class="mt-2 text-label text-muted-foreground">On a page that isn't on the kit, `import('@parasolui/ui/lightbox/standalone')` on the first click loads the lightbox alone (about 10 KB gzipped, its CSS with it). Click this one.</p>
