<!-- insertMentionLink: @ links another page. Type @ and a title: with Insert links on, the pick is an ordinary link ([Title](/post/) in the Markdown below); off, a mention chip. -->
<script lang="ts">
	import { PageEditor, toMarkdown, readPage, type MentionSource } from '@parasolui/editor'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'

	const POSTS = [
		{ title: 'How to Study Effectively', href: '/how-to-study/' },
		{ title: 'The Pomodoro Technique, Explained', href: '/pomodoro-technique/' },
		{ title: 'Note-Taking Systems Compared: Cornell, Outline, Mind Map and Zettelkasten', href: '/note-taking-systems/' },
	]
	let links = $state(true)
	const source = (asLinks: boolean): MentionSource => ({
		search: (q) =>
			POSTS.filter((p) => p.title.toLowerCase().includes(q.toLowerCase()))
				.sort((a, b) => Number(!a.title.toLowerCase().startsWith(q.toLowerCase())) - Number(!b.title.toLowerCase().startsWith(q.toLowerCase())))
				.map((p) => ({ id: `post:${p.href}`, label: p.title, group: 'Posts', icon: 'lucide:file-text', href: p.href })),
		get: (id) => {
			const post = POSTS.find((p) => `post:${p.href}` === id)
			return post ? { label: post.title, icon: 'lucide:file-text' } : null
		},
		dates: false,
		links: asLinks,
	})
	let doc = $state<unknown>({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Start with ' }] }] })
	const markdown = $derived(toMarkdown(readPage(doc).doc))
</script>

<div class="flex flex-col gap-3">
	<Label class="flex items-center gap-2"><Switch bind:checked={links} />Insert links</Label>
	<div class="h-48 max-w-2xl overflow-auto rounded-lg border p-4">
		{#key links}
			<PageEditor {doc} onchange={(d) => (doc = d)} services={{ mentions: source(links) }} />
		{/key}
	</div>
	<pre class="max-w-2xl overflow-auto rounded-lg bg-muted p-3 text-label whitespace-pre-wrap" aria-label="Markdown">{markdown}</pre>
</div>
