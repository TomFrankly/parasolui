<!-- PictureView: pictures in PageEditor. They load lazily and keep their space before they load (`mediaPaths.size`). With Image bar on, point at a picture for Caption, Expand, Add link, Copy image and Download; its ⋯ menu lists them again with Alt text, Duplicate and Delete. Delete moves the picture's file to the app's trash (`mediaPaths.trash`), listed under the page; Backspace only takes the picture out. -->
<script lang="ts">
	import { PageEditor, toMarkdown, readPage, type MediaPaths } from '@parasolui/editor'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'
	import { HARBOUR, LIGHTHOUSE } from '../../sample-pictures'

	const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
	const picture = (src: string, alt: string, caption: string | null = null, link: string | null = null) => ({ type: 'image', attrs: { src, alt, caption, link } })
	let doc = $state<unknown>({
		type: 'doc',
		content: [
			p('Images keep their space before they load, so this text never moves.'),
			picture('harbour', 'A red boat in a harbor', null, 'https://example.com/harbor'),
			p('This one has no alt text yet: point at it and pick Add alt text from its ⋯ menu.'),
			picture('lighthouse', '', 'A lighthouse at dusk'),
		],
	})
	// The app's media service: stored names to addresses, the pictures' own sizes and their copies.
	const files: Record<string, typeof HARBOUR> = { harbour: HARBOUR, lighthouse: LIGHTHOUSE }
	// The app's trash: Delete moves a picture's file here (an app would ask its file system).
	let trashed = $state<string[]>([])
	const mediaPaths: MediaPaths = {
		url: (src) => files[src]?.src ?? src,
		path: (url) => Object.keys(files).find((k) => files[k].src === url) ?? url,
		size: (src) => (files[src] ? { width: files[src].width!, height: files[src].height! } : null),
		srcset: (src) => (files[src] ? `${files[src].src} ${files[src].width}w` : null),
		trash: async (src) => {
			if (!files[src]) return false
			trashed = [...trashed, src]
			return true
		},
	}
	let bar = $state(true)
	const markdown = $derived(toMarkdown(readPage(doc).doc))
</script>

<div class="flex flex-col gap-3">
	<Label class="flex items-center gap-2"><Switch bind:checked={bar} />Image bar</Label>
	<div class="h-96 max-w-2xl overflow-auto rounded-lg border p-4 pl-10">
		{#key bar}
			<PageEditor {doc} onchange={(d) => (doc = d)} pictureBar={bar} services={{ mediaPaths }} />
		{/key}
	</div>
	<pre class="max-w-2xl overflow-auto rounded-lg bg-muted p-3 text-label whitespace-pre-wrap" aria-label="Markdown">{markdown}</pre>
	<p class="m-0 text-label text-muted-foreground" aria-live="polite">In the trash: {trashed.length ? trashed.join(', ') : 'nothing'}</p>
</div>
