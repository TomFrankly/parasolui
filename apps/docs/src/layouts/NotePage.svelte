<!-- One note's page: its title, typed in place, and its text in the block editor. `bar` is the page's top bar. -->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { PageShell } from '@parasolui/views'
	import PageEditor from '@parasolui/editor/page-editor'
	import { source } from './notes'

	let { id, bar }: { id: string; bar: Snippet } = $props()
	const title = $derived(String(source.cell(id, 'title').value ?? ''))
</script>

<!-- #region page -->
{#key id}
	<PageShell {bar} {title} label={title || 'Untitled'} ontitleinput={(e) => source.write([{ row: id, field: 'title', value: e.currentTarget.value }], 'Rename note')}>
		<div data-toc-content>
			<PageEditor {id} initialDoc={source.body(id)} label="{title || 'Untitled'}, text" onchange={(doc, id) => source.setBody(id, doc)} />
		</div>
	</PageShell>
{/key}
<!-- #endregion -->
