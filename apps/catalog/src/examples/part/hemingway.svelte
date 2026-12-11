<!-- hemingway: Hemingway mode for PageEditor (`hemingway={options}`, null for off). The paragraph you're in stays lit and the rest dim; Backspace and the arrows can be turned off; the line you type stays at one height, or with Keep the line in place off, a paragraph you move to comes to that height. The room above and below the text is sized to this pane; with a title of your own, `data-pm-page` on what holds the title and the editor puts the room above the title, so the title moves down with the text. -->
<script lang="ts">
	import { HEMINGWAY_DEFAULTS, PageEditor } from '@parasolui/editor'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'

	const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
	let doc = $state<unknown>({ type: 'doc', content: [p('Call me Ishmael. Some years ago, never mind how long precisely, I thought I would sail about a little.'), p('Whenever I find myself growing grim about the mouth, I account it high time to get to sea.'), p('Click in a paragraph and type.')] })
	let on = $state(true)
	let o = $state({ ...HEMINGWAY_DEFAULTS })
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-4">
		<Label class="flex items-center gap-2"><Switch bind:checked={on} />Hemingway mode</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={o.backspace} disabled={!on} />Allow backspace</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={o.navigation} disabled={!on} />Allow navigation</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={o.dim} disabled={!on} />Dim other paragraphs</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={o.anchor} disabled={!on} />Keep the line in place</Label>
	</div>
	<div class="h-64 max-w-xl overflow-auto rounded-lg border p-4" data-testid="hemingway-pane">
		<div data-pm-page>
			<h2 class="mb-2 text-heading font-semibold" data-testid="hemingway-title">Loomings</h2>
			<PageEditor {doc} onchange={(d) => (doc = d)} hemingway={on ? o : null} />
		</div>
	</div>
</div>
