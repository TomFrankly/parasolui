<!-- callout: callouts read from Markdown (`fromMarkdown`). GitHub's alerts, `> [!TIP]`, and Obsidian's callouts, `> [!faq]- Title`: any type reads as a callout (Obsidian's types take the nearest kind's color and Obsidian's icon), and its title shows in place of the kind's name. Below, the page written back with `writeMarkdown`: each callout's first line comes back as it was read until its kind changes. Click a callout's name to change its kind. -->
<script lang="ts">
	import { PageEditor, schema } from '@parasolui/editor'
	import { fromMarkdown, writeMarkdown } from '@parasolui/editor/markdown'

	type Page = ReturnType<typeof fromMarkdown>

	const source = [
		'> [!TIP]',
		'> GitHub’s alert, as GitHub writes it.',
		'',
		'> [!faq]- Can it fold?',
		'> Obsidian’s type, with a fold mark and a title. FAQ takes the Warning color; the fold mark is kept and written back.',
		'',
	].join('\n')
	const first = fromMarkdown(source, schema)
	let doc = $state.raw<Page>(first)
	const markdown = $derived(writeMarkdown(doc))
</script>

<div class="flex max-w-xl flex-col gap-3">
	<div class="h-80 overflow-auto rounded-lg border p-4">
		<PageEditor initialDoc={first} output="node" onchange={(d) => d && (doc = d as Page)} />
	</div>
	<pre class="max-w-2xl overflow-auto rounded-lg bg-muted p-3 text-label whitespace-pre-wrap" aria-label="Markdown" data-testid="callout-markdown">{markdown}</pre>
</div>
