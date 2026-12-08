<!--
  ChatMarkdown: an answer's Markdown as reading text. Edit the source: HTML is shown as text, never
  run, and a javascript: link is drawn as its words.
-->
<script
	lang="ts"
	module>
	export const also = ['part:parsemarkdown']
</script>

<script lang="ts">
	import { ChatMarkdown } from '@parasolui/ui/chat'
	import { Textarea } from '@parasolui/ui/textarea'
	import { SAMPLE_ANSWER } from '../../fake-stream'

	let text = $state(`${SAMPLE_ANSWER}\n\n- Nested\n  - lists *work*\n- <b>HTML</b> stays text, and [this](javascript:alert(1)) isn't a link.`)
</script>

<div class="grid max-w-4xl gap-4 md:grid-cols-2">
	<Textarea
		bind:value={text}
		aria-label="Markdown"
		class="min-h-80 font-mono text-label" />
	<ChatMarkdown {text} />
</div>
