<!-- emoji: the emoji picker on : (PageEditor `emoji`). Type a colon after a space and a few letters (:party): ↑ ↓ move, Enter picks, Escape closes it. 10:30 and https:// stay text. -->
<script lang="ts">
	import { PageEditor } from '@parasolui/editor'

	const p = (text: string) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] })
	let doc = $state<unknown>({
		type: 'doc',
		content: [p('Type :party or :smile after a space.'), p('The meeting is at 10:30, see https://example.com.'), p('')],
	})
</script>

<div class="h-64 max-w-xl overflow-auto rounded-lg border p-4">
	<PageEditor {doc} onchange={(d) => (doc = d)} emoji />
</div>
