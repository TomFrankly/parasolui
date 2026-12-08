<!-- tabletools: table tools (PageEditor `tableTools`). Point at the table: drag a row's grip on the left edge (or a column's on the top) to move it, use the + strips on the right and bottom edges to add a column or row, and open a column's grip menu to Sort A → Z. -->
<script lang="ts">
	import { PageEditor } from '@parasolui/editor'

	const cell = (type: string, text: string, align: string | null = null) => ({ type, attrs: { align }, content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }] })
	const row = (type: string, ...cells: ([string] | [string, string])[]) => ({ type: 'table_row', content: cells.map(([t, a]) => cell(type, t, a ?? null)) })
	let doc = $state<unknown>({
		type: 'doc',
		content: [
			{
				type: 'table',
				content: [
					row('table_header', ['Fruit'], ['Price', 'right'], ['Stock', 'right']),
					row('table_cell', ['Pear'], ['1.20', 'right'], ['10', 'right']),
					row('table_cell', ['Apple'], ['0.80', 'right'], ['2', 'right']),
					row('table_cell', ['Cherry'], ['4.00', 'right'], ['', 'right']),
					row('table_cell', ['Banana'], ['0.30', 'right'], ['24', 'right']),
				],
			},
			{ type: 'paragraph', content: [{ type: 'text', text: 'The + strips never cover this line.' }] },
		],
	})
</script>

<div class="h-96 max-w-xl overflow-auto rounded-lg border p-4 pr-8">
	<PageEditor {doc} onchange={(d) => (doc = d)} tableTools />
</div>
