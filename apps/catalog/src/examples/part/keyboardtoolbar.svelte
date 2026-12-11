<!-- keyboardtoolbar: the row of tools on top of a phone's keyboard (PageEditor on a touch screen). With a mouse it never shows on its own, so here it is drawn under the page (`inline`). Put the caret in the page and press a tool: Turn into swaps the row for the block kinds; the row scrolls sideways. Open the catalog on a phone, or with touch emulation, to see it on the keyboard. -->
<script lang="ts">
	import { KeyboardToolbar, PageEditor, type PageEditorHandle } from '@parasolui/editor'

	const p = (text: string) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })
	let doc = $state<unknown>({
		type: 'doc',
		content: [p('Put the caret here, then press a tool below.'), p('Move this line up or down, or indent it under the one above.')],
	})
	let editor = $state<PageEditorHandle>()
</script>

<div class="flex max-w-sm flex-col gap-3">
	<div class="h-40 overflow-auto rounded-lg border p-4">
		<PageEditor {doc} onchange={(d) => (doc = d)} onready={(h) => (editor = h)} keyboardToolbar={false} />
	</div>
	{#if editor}
		<KeyboardToolbar view={editor.view} near={editor.view.dom} inline onlink={() => editor?.editLink()} canLink={() => !!editor?.canEditLink()} />
	{/if}
</div>
