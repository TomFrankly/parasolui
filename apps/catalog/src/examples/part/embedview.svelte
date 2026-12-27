<!-- EmbedView: a video page in PageEditor, as its card until it's played. The card shows the video's own title (the app's, or the block's picture text `![Title](href)`), so a pasted video has no caption. With PageEditor's `pictureBar` on, point at it for its bar: Caption (written under the player and kept as its title, `![video](href "caption")`) and Open in YouTube, with Copy link, Duplicate and Delete in its ⋯ menu. The second one was written as a picture, with its title as the picture text, and is written back the same. -->
<script lang="ts">
	import { PageEditor, toMarkdown, readPage, knownEmbedUrl, type Embeds } from '@parasolui/editor'
	import { HARBOUR } from '../../sample-pictures'

	const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
	let doc = $state<unknown>({
		type: 'doc',
		content: [
			p('A pasted video page: its card shows its title, and it has no caption. Point at it and pick Caption to add one.'),
			{ type: 'embed', attrs: { href: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' } },
			p('This one has a caption of its own under it.'),
			{ type: 'embed', attrs: { href: 'https://www.youtube.com/embed/aqz-KE-bpKQ', alt: 'Big Buck Bunny', title: 'The short we watched at the team offsite, from the second minute' } },
		],
	})
	// A card with a poster of the app's own, so the page loads no player (and nothing from the web) until one is played.
	const embeds: Embeds = { player: knownEmbedUrl, card: () => ({ poster: HARBOUR.src, title: 'Big Buck Bunny', provider: 'YouTube' }) }
	const markdown = $derived(toMarkdown(readPage(doc).doc))
</script>

<div class="flex flex-col gap-3">
	<div class="h-96 max-w-2xl overflow-auto rounded-lg border p-4 pl-10">
		<PageEditor {doc} onchange={(d) => (doc = d)} pictureBar services={{ embeds }} />
	</div>
	<pre class="max-w-2xl overflow-auto rounded-lg bg-muted p-3 text-label whitespace-pre-wrap" aria-label="Markdown">{markdown}</pre>
</div>
