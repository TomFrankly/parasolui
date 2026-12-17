<!--
  PageTitleField: a message's Subject and its preview line, over its body, with no PageShell. The
  example sets a TitleFlow, so Enter, ↓ and Tab in the Subject go into the text, and ↑ on the
  text's first line comes back. The preview line under it is the muted one-line subtitle.
-->
<script lang="ts">
	import { PageEditor } from '@parasolui/editor'
	import { TitleFlow, setTitleFlow } from '@parasolui/editor/title-flow'
	import { PageTitleField } from '@parasolui/views'

	setTitleFlow(new TitleFlow())
	let subject = $state('Spring sale starts Monday')
	let preview = $state('')
	let doc = $state<unknown>({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Everything in the shop is 20% off for a week.' }] }] })
</script>

<div class="flex flex-col gap-2 rounded-lg border border-border p-6">
	<PageTitleField bind:value={subject} placeholder="Subject" label="Subject" />
	<PageTitleField bind:value={preview} variant="subtitle" placeholder="Preview text" label="Preview text" />
	<div class="mt-2"><PageEditor {doc} label="Message" onchange={(d) => (doc = d)} /></div>
</div>
