<!-- toggleheadings: toggle headings (PageEditor `toggleHeadings`). Click a chevron to open a section. Type / and Toggle heading 2 on a new line, or > at the start of a heading; Backspace at the start of a title turns it back into a heading. -->
<script lang="ts">
	import { PageEditor } from '@parasolui/editor'

	const t = (text: string) => ({ type: 'text', text })
	const p = (text: string) => ({ type: 'paragraph', content: text ? [t(text)] : [] })
	const section = (level: number, title: string, ...body: unknown[]) => ({
		type: 'toggle',
		content: [{ type: 'toggle_summary', attrs: { heading: level }, content: [t(title)] }, ...body],
	})
	let doc = $state<unknown>({
		type: 'doc',
		content: [
			section(2, 'Shipping', p('Orders ship in two days.'), p('Tracking comes by email.')),
			section(2, 'Returns', p('Send it back within 30 days.')),
			section(3, 'Smaller question', p('Answered here.')),
			p('Type / then Toggle heading 2, or > at the start of a heading.'),
		],
	})
</script>

<div class="h-80 max-w-xl overflow-auto rounded-lg border p-4">
	<PageEditor {doc} onchange={(d) => (doc = d)} toggleHeadings />
</div>
