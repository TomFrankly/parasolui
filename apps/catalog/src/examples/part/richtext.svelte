<!-- RichText: rich text as a value, on one line and wrapped, with a link the guard keeps and one it refuses. -->
<script lang="ts" module>
	export const also = ['part:cleanrich']
</script>

<script lang="ts">
	import { RichText, cleanRich, richPlain } from '@parasolui/ui/value'

	// Untyped data, as it would come from a file: cleanRich keeps the safe link and drops the other's.
	const notes = cleanRich([
		[{ text: 'Ships ' }, { text: 'Friday', bold: true }, { text: ', after the ' }, { text: 'review', italic: true }, { text: '.' }],
		[{ text: 'Spec: ' }, { text: 'the data views', link: 'https://example.com/specs/data-views', underline: true }, { text: '; old note: ' }, { text: 'struck', strike: true }, { text: ' and ' }, { text: 'a script link', link: 'javascript:alert(1)' }, { text: '.' }],
	])
</script>

<div class="flex flex-col gap-4 text-label">
	<div class="flex items-center gap-3">
		<span class="w-20 flex-none text-muted-foreground">One line</span>
		<div class="w-64 min-w-0 rounded-md border border-border p-2"><RichText value={notes} /></div>
	</div>
	<div class="flex items-start gap-3">
		<span class="w-20 flex-none text-muted-foreground">wrap</span>
		<div class="w-64 min-w-0 rounded-md border border-border p-2"><RichText value={notes} wrap /></div>
	</div>
	<div class="flex items-start gap-3">
		<span class="w-20 flex-none text-muted-foreground">richPlain</span>
		<pre class="w-64 min-w-0 whitespace-pre-wrap text-muted-foreground">{richPlain(notes)}</pre>
	</div>
</div>
