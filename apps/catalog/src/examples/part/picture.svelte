<!-- Pictures framed on a focal point: click anywhere on the whole picture to put the focal point there. Every crop beside it (a banner, a card, a phone) keeps that spot in view, with nothing stored but the point and the zoom. -->
<script lang="ts">
	import { frameStyle, type Picture } from '@parasolui/ui/picture'
	import { HARBOUR } from '../../sample-pictures'

	let pic = $state<Picture>({ ...HARBOUR, focus: [0.35, 0.65] })
	const shapes = [
		['Banner', 'h-16 w-64'],
		['Card', 'h-24 w-24'],
		['Phone', 'h-28 w-16'],
	] as const
	function place(e: MouseEvent) {
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
		pic = { ...pic, focus: [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] }
	}
</script>

<div class="flex flex-wrap items-start gap-4">
	<!-- button-ok: the whole picture is the control; a click on it places the point -->
	<button type="button" class="relative block w-64 cursor-crosshair overflow-hidden rounded-lg p-0" aria-label="Whole picture: click to put the focal point there" onclick={place} data-testid="picture-whole">
		<img src={pic.src} alt="" class="block w-full" />
		<span class="absolute size-3 -translate-1/2 rounded-full border-2 border-background bg-primary shadow" style:left="{pic.focus![0] * 100}%" style:top="{pic.focus![1] * 100}%"></span>
	</button>
	{#each shapes as [name, size] (name)}
		<figure class="m-0 flex flex-col gap-1">
			<div class="{size} overflow-hidden rounded-md bg-muted"><img src={pic.src} alt="" class="block h-full w-full" style={frameStyle(pic)} /></div>
			<figcaption class="text-caption text-muted-foreground">{name}</figcaption>
		</figure>
	{/each}
</div>
