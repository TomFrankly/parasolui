<!-- setBrokenLinks: links the app knows are broken. Mark broken links draws a dotted underline and an icon (its tooltip says why); point at the link for its card. The page itself doesn't change. -->
<script lang="ts">
	import { PageEditor } from '@parasolui/editor'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'

	const linked = (text: string, href: string) => ({ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] })
	let doc = $state<unknown>({
		type: 'doc',
		content: [
			{ type: 'paragraph', content: [{ type: 'text', text: 'Read ' }, linked('my old study guide', '/old-study-guide/'), { type: 'text', text: ' first, then ' }, linked('the Pomodoro post', '/pomodoro-technique/'), { type: 'text', text: ' and ' }, linked('this video', 'https://example.com/removed-video'), { type: 'text', text: '.' }] },
		],
	})
	let marked = $state(true)
	const broken = { '/old-study-guide/': 'No post at this address', 'https://example.com/removed-video': 'The link checker got 404 Not Found' }
</script>

<div class="flex flex-col gap-3">
	<Label class="flex items-center gap-2"><Switch bind:checked={marked} />Mark broken links</Label>
	<div class="h-40 max-w-2xl overflow-auto rounded-lg border p-4">
		<PageEditor {doc} onchange={(d) => (doc = d)} linkPreview brokenLinks={marked ? broken : null} />
	</div>
</div>
