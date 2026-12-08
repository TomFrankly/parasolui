<!-- Rule 81: a page of blocks. Press in the margin beside or under the text and drag a box: every block it touches is selected. Then try ↑ ↓, ⇧↓, Backspace and ⌘Z. Each block has a grip beside it (on hover, or beside the caret): drag it to move the block (or every selected block), click it or press ⌘/ for the block's menu, ⌥⇧↑ ⌥⇧↓ move it. Hover the edge of the divider for a + line that adds a paragraph there. Copied list rows paste into other apps as nested lists. -->
<script lang="ts">
	import PageEditor from '@parasolui/editor/PageEditor.svelte'

	const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
	const row = (text: string, depth = 0) => ({ type: 'flat_list_item', attrs: { kind: 'bullet', depth }, content: [{ type: 'text', text }] })
	const doc = {
		type: 'doc',
		content: [
			{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Packing list' }] },
			p('Start a drag in the margin to the left of this line, and pull it down.'),
			row('Tent'),
			row('Poles', 1),
			row('Pegs', 1),
			row('Stove'),
			p('A row takes its sub-rows with it.'),
			p('Drag the grip beside a block to move it, or click the grip for its menu.'),
			{ type: 'horizontal_rule' },
			p('Hover the edge of the divider above: a + line adds a paragraph there.'),
		],
	}
</script>

<div class="page" data-box-select-area>
	<PageEditor {doc} label="Example page" onchange={() => {}} />
</div>

<style>
	.page {
		padding: var(--parasol-space-4) var(--parasol-space-8) var(--parasol-space-8);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
	}
</style>
