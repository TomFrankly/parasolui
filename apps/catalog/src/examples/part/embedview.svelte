<!-- EmbedView: a video page in PageEditor, as its card until it's played. With PageEditor's `pictureBar` on, point at it for its bar: Caption (written under the player and kept as its title, `![video](href "caption")`) and Open in YouTube, with Copy link, Duplicate and Delete in its ⋯ menu. The second one was written as a picture (`![](…)`), and is written back the same. -->
<script lang="ts">
	import { PageEditor, toMarkdown, readPage, knownEmbedUrl, type Embeds } from '@parasolui/editor'
	import { HARBOUR } from '../../sample-pictures'

	const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
	let doc = $state<unknown>({
		type: 'doc',
		content: [
			p('A video page plays in place. Point at it for its bar.'),
			{ type: 'embed', attrs: { href: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', title: 'A walk around the harbor' } },
			p('This one has no caption yet: point at it and pick Caption.'),
			{ type: 'embed', attrs: { href: 'https://www.youtube.com/embed/aqz-KE-bpKQ', alt: '' } },
		],
	})
	// A card with a poster of the app's own, so the page loads no player (and nothing from the web) until one is played.
	const embeds: Embeds = { player: knownEmbedUrl, card: () => ({ poster: HARBOUR.src, provider: 'YouTube' }) }
	const markdown = $derived(toMarkdown(readPage(doc).doc))
</script>

<div class="flex flex-col gap-3">
	<div class="h-96 max-w-2xl overflow-auto rounded-lg border p-4">
		<PageEditor {doc} onchange={(d) => (doc = d)} pictureBar services={{ embeds }} />
	</div>
	<pre class="max-w-2xl overflow-auto rounded-lg bg-muted p-3 text-label whitespace-pre-wrap" aria-label="Markdown">{markdown}</pre>
</div>
