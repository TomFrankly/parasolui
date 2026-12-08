<!-- Cover: point at the cover for its bar. Change searches the catalog's sources (Gradients, made offline, first); the picture and its framing are kept in this browser; Reposition frames it on a focal point (drag, click what matters, wheel or pinch, or drag the zoom %, ⌘ for fine). The card beside it uses the same framing, so you can see a crop chosen here hold in another shape. ⋯ → Info lists the picture's details. -->
<script lang="ts">
	import { Cover } from '@parasolui/ui/cover'
	import { Button } from '@parasolui/ui/button'
	import { frameStyle, pictureOf, type Picture } from '@parasolui/ui/picture'
	import { LIGHTHOUSE } from '../../sample-pictures'
	import { keptGet, keptSet } from '../../kept'

	const KEY = 'example-cover'
	let cover = $state<Picture | null>({ ...LIGHTHOUSE, focus: [0.78, 0.4] })
	// The last cover set here, back after a reload ({ picture: null } once it was removed).
	let changed = false
	void keptGet<{ picture: Picture | null }>(KEY).then((kept) => {
		if (kept && !changed) cover = kept.picture
	})
	const change = (p: Picture | null) => {
		changed = true
		cover = p
		void keptSet(KEY, { picture: $state.snapshot(p) })
	}
	const pic = $derived(pictureOf(cover))
	const value = $derived(pic ? JSON.stringify({ title: pic.title, focus: pic.focus, zoom: pic.zoom }) : 'null')
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-start gap-4">
		<article class="min-w-0 flex-[1_1_24rem] overflow-hidden rounded-lg border border-border bg-background" data-testid="cover-page">
			<Cover picture={cover} onchange={change} />
			{#if !cover}
				<Button variant="ghost" size="sm" class="mx-4 mt-3" onclick={() => change({ ...LIGHTHOUSE })}>Add a cover</Button>
			{/if}
			<div class="px-5 pt-3 pb-5">
				<h3 class="m-0 text-title font-semibold">Field notes</h3>
				<p class="m-0 mt-1 text-label text-muted-foreground">Drafting · updated today</p>
			</div>
		</article>
		<figure class="m-0 flex flex-col gap-1" aria-label="The same cover on a card">
			<div class="h-28 w-24 overflow-hidden rounded-lg bg-muted">
				{#if pic}<img src={pic.src} alt="" class="block h-full w-full" style={frameStyle(pic)} data-testid="cover-card-img" />{/if}
			</div>
			<figcaption class="text-caption text-muted-foreground">On a card</figcaption>
		</figure>
	</div>
	<p class="m-0 font-mono text-caption text-muted-foreground" aria-live="polite" data-testid="cover-value">{value}</p>
</div>
