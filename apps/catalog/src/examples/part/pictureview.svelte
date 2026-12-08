<!-- PictureView: pictures in PageEditor. They load lazily and keep their space before they load (`mediaPaths.size`). With Image bar on, point at a picture for Caption, Alt text and Download; Alt text opens a flyout. -->
<script lang="ts">
	import { PageEditor, toMarkdown, readPage, type MediaPaths } from '@parasolui/editor'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'
	import { HARBOUR, LIGHTHOUSE } from '../../sample-pictures'

	const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
	const picture = (src: string, alt: string, caption: string | null = null) => ({ type: 'image', attrs: { src, alt, caption } })
	let doc = $state<unknown>({
		type: 'doc',
		content: [
			p('Images keep their space before they load, so this text never moves.'),
			picture('harbour', 'A red boat in a harbor'),
			p('This one has no alt text yet: point at it and pick Add alt text.'),
			picture('lighthouse', '', 'A lighthouse at dusk'),
		],
	})
	// The app's media service: stored names to addresses, the pictures' own sizes and their copies.
	const files: Record<string, typeof HARBOUR> = { harbour: HARBOUR, lighthouse: LIGHTHOUSE }
	const mediaPaths: MediaPaths = {
		url: (src) => files[src]?.src ?? src,
		path: (url) => Object.keys(files).find((k) => files[k].src === url) ?? url,
		size: (src) => (files[src] ? { width: files[src].width!, height: files[src].height! } : null),
		srcset: (src) => (files[src] ? `${files[src].src} ${files[src].width}w` : null),
	}
	let bar = $state(true)
	const markdown = $derived(toMarkdown(readPage(doc).doc))
</script>

<div class="flex flex-col gap-3">
	<Label class="flex items-center gap-2"><Switch bind:checked={bar} />Image bar</Label>
	<div class="h-96 max-w-2xl overflow-auto rounded-lg border p-4">
		{#key bar}
			<PageEditor {doc} onchange={(d) => (doc = d)} pictureBar={bar} services={{ mediaPaths }} />
		{/key}
	</div>
	<pre class="max-w-2xl overflow-auto rounded-lg bg-muted p-3 text-label whitespace-pre-wrap" aria-label="Markdown">{markdown}</pre>
</div>
