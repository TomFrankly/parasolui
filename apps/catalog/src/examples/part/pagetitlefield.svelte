<!--
  PageTitleField: a message's Subject and its preview line, over its body, with no PageShell. The
  example sets a TitleFlow, so Enter, ↓ and Tab in the Subject go into the text, and ↑ on the
  text's first line comes back. The preview line under it is the muted subtitle at the text's size
  (`size="body"`), wrapping onto as many lines as it needs; the Summary under the second title is
  the default subtitle, a Heading 3's size on one line.
-->
<script lang="ts">
	import { PageEditor } from '@parasolui/editor'
	import { TitleFlow, setTitleFlow } from '@parasolui/editor/title-flow'
	import { PageTitleField } from '@parasolui/views'

	setTitleFlow(new TitleFlow())
	let subject = $state('Spring sale starts Monday')
	let preview = $state('A week of 20% off everything in the shop, from the first day of spring until the following Monday, with free delivery on orders over $50.')
	let title = $state('Field notes')
	let summary = $state('')
	// A flow of its own: the second title has no text under it to go into.
	const own = new TitleFlow()
	let doc = $state<unknown>({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Everything in the shop is 20% off for a week.' }] }] })
</script>

<div class="flex flex-col gap-2 rounded-lg border border-border p-6">
	<PageTitleField bind:value={subject} placeholder="Subject" label="Subject" />
	<PageTitleField bind:value={preview} variant="subtitle" size="body" placeholder="Preview text" label="Preview text" />
	<div class="mt-2"><PageEditor {doc} label="Message" onchange={(d) => (doc = d)} /></div>
</div>
<div class="mt-4 flex flex-col gap-2 rounded-lg border border-border p-6">
	<PageTitleField bind:value={title} label="Page title" flow={own} />
	<PageTitleField bind:value={summary} variant="subtitle" placeholder="Add a summary" label="Summary" />
</div>
