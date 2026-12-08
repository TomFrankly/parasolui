<!-- find: find and replace in a page (PageEditor `find`). Click in the page and press ⌘F: the bar opens with the selected text; ⌘G steps even from outside the field, Show Replace opens Replace and Replace All (one undo step), Escape leaves the match selected. -->
<script lang="ts">
	import { PageEditor } from '@parasolui/editor'

	const p = (...content: unknown[]) => ({ type: 'paragraph', content })
	const t = (text: string, marks?: { type: string }[]) => ({ type: 'text', text, ...(marks && { marks }) })
	let doc = $state<unknown>({
		type: 'doc',
		content: [
			p(t('The cat sat on the mat. Another cat watched the first cat from the window.')),
			p(t('A match can cross marks: half'), t('cat', [{ type: 'strong' }]), t(' is found as "halfcat".')),
			p(t('Select a word and press ⌘F, then try ⌘G, ⇧⌘G and Replace All.')),
		],
	})
</script>

<div class="h-72 max-w-xl overflow-auto rounded-lg border p-4">
	<PageEditor {doc} onchange={(d) => (doc = d)} find />
</div>
