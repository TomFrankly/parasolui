<!-- footnotes: footnotes in a page (PageEditor `footnotes`). Put the caret in the first sentence and press ⌘⇧8, or type [^note]: the numbers follow the order of the references. Click a number to go to its note, and the note's number to come back. -->
<script lang="ts">
	import { PageEditor } from '@parasolui/editor'

	const p = (...content: unknown[]) => ({ type: 'paragraph', content })
	const t = (text: string) => ({ type: 'text', text })
	const ref = (label: string) => ({ type: 'footnote_ref', attrs: { label } })
	const note = (label: string, text: string) => ({ type: 'footnote', attrs: { label }, content: [t(text)] })
	let doc = $state<unknown>({
		type: 'doc',
		content: [
			p(t('Grids save as you type.'), ref('1'), t(' Rows can hold pages of their own.'), ref('2')),
			p(t('Put the caret after a word and press ⌘⇧8, or type [^note].')),
			note('1', 'In your browser first, then on the server.'),
			note('2', 'Open a row with Space.'),
		],
	})
</script>

<div class="h-80 max-w-xl overflow-auto rounded-lg border p-4">
	<PageEditor {doc} onchange={(d) => (doc = d)} footnotes />
</div>
