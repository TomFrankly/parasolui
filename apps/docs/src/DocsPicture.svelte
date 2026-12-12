<!--
  A picture in a docs page: a click opens it large in the kit's lightbox (on a reading page the
  picture has no other click, so one click, as docs sites and Medium do; ↵ or Space when focused),
  and its action bar in the top-right corner on hover offers Open large, Copy image, Copy image
  address, Download and Open in new tab.
  A file named `name@2x.png` is a 2× screenshot (docs/writing-docs.md): its srcset says so, so the
  browser lays it out at half its pixels and it stays sharp on a Retina screen.
-->
<script lang="ts">
	import { ActionBar, type BarAction } from '@parasolui/ui/action-bar'
	import { openLightbox } from '@parasolui/ui/lightbox'
	import { copyPicture, copyPictureAddress, downloadPicture, openPicture, type Picture } from '@parasolui/ui/picture'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { toaster } from './toaster'

	let { url, alt, caption, src }: { url: string; alt: string; caption: string; src?: string } = $props()

	let img = $state<HTMLImageElement | null>(null)
	/** The `@2x` in a file's name: how many of its pixels make one CSS pixel. */
	const density = $derived(Number(url.match(/@(\d)x\.\w+$/)?.[1] ?? 1))
	const picture = $derived<Picture>({ src: url, title: alt || caption || undefined })

	const open = () => img && openLightbox(img)
	const say = (ok: boolean, done: string, failed: string) => (ok ? toaster.success(done) : toaster.error(failed))

	const actions: BarAction[] = [
		{ id: 'picture.open', label: 'Open large', icon: 'lucide:expand', run: open },
		{ id: 'picture.copy', label: 'Copy image', icon: 'lucide:copy', run: async () => say(await copyPicture(picture), 'Image copied', "Couldn't copy the image") },
		{ id: 'picture.download', label: 'Download', icon: 'lucide:download', run: async () => say(await downloadPicture(picture), 'Image downloaded', "Couldn't download the image") },
	]
	const more: BarAction[] = [
		{ id: 'picture.copyAddress', label: 'Copy image address', icon: 'lucide:link', run: async () => say(await copyPictureAddress(picture), 'Image address copied', "Couldn't copy the address") },
		{ id: 'picture.newTab', label: 'Open in new tab', icon: 'lucide:external-link', run: () => void openPicture(picture) },
	]
</script>

<figure class="docs-picture" data-parasol-src={src}>
	<div class="docs-picture-frame">
		<!-- button-ok: the picture itself, which opens large (a docs page's pictures have no other click) -->
		<button type="button" class="docs-picture-open" aria-label="Open {alt || 'picture'} large" onclick={open} {@attach shellTooltip({ text: 'Open large' })}>
			<img bind:this={img} src={url} srcset={density > 1 ? `${url} ${density}x` : undefined} {alt} loading="lazy" />
		</button>
		<ActionBar label="Image" {actions} {more} />
	</div>
	{#if caption}<figcaption>{caption}</figcaption>{/if}
</figure>
