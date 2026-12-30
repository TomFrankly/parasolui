<!-- readNotion and writeNotion: a page as Notion's API gives it, opened in the editor. Edit it, and the change to send back is under it: only the blocks that were edited. -->
<script lang="ts">
	import { PageEditor } from '@parasolui/editor'
	import { changeFor, readNotion, writeNotion, type NotionBlock } from '@parasolui/editor/notion'
	import { CodeBlock } from '@parasolui/ui/code-block'

	const MARKDOWN = `# Trip to Lisbon

Three days in <span color="blue">May</span>, mostly on foot.

<callout icon="🧳" color="yellow_bg">
Pack light

- One bag each
- Good shoes
</callout>

<toggle heading="h2">
Day one

- [x] Book the hotel
- [ ] Walk up to the castle
</toggle>

<columns>
<column>
Tram 28
</column>
<column>
<p color="green">
Pastéis de Belém
</p>
</column>
</columns>

<bookmark source="https://example.com/lisbon">
A guide to Lisbon
</bookmark>`

	const { doc, pieces } = readNotion(MARKDOWN)
	let edited = $state.raw<NotionBlock>(doc)
	const texts = (p: { text: string }[]) => p.map((x) => x.text)
	const change = $derived(changeFor(texts(pieces), texts(writeNotion(edited, pieces))))
</script>

<div class="flex flex-col gap-4">
	<PageEditor initialDoc={doc} onchange={(page) => (edited = (page as NotionBlock | null) ?? { type: 'doc' })} />
	<div data-testid="notion-change">
		<CodeBlock language="json" code={change ? JSON.stringify(change, null, 2) : '// Nothing to send yet'} />
	</div>
</div>
