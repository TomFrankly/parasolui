<script lang="ts" module>
	export const also = ['part:applytreeop']
</script>

<!-- Tree: a docs site's nav you can rearrange. Drag a page onto another's middle to nest it, or near its top or bottom to reorder; drag sections by their heading. From the keyboard: ⌥↑ ⌥↓ ⌥→ ⌥←, F2 renames, Delete asks, ⇧F10 opens the menu. Pages under “Changelog” refuse to move, so the change comes back. -->
<script lang="ts">
	import { Tree, type TreeOp, type TreeSection } from '@parasolui/ui/tree'

	let tree = $state<TreeSection[]>([
		{
			id: 'guides',
			label: 'Guides',
			nodes: [
				{ id: 'start', label: 'Getting started', icon: 'lucide:book-open', children: [{ id: 'install', label: 'Install' }, { id: 'first-grid', label: 'Your first grid' }] },
				{ id: 'formulas', label: 'Formulas', icon: 'lucide:function-square' },
				{ id: 'sharing', label: 'Sharing', icon: 'lucide:users' },
			],
		},
		{
			id: 'reference',
			label: 'Reference',
			nodes: [
				{ id: 'functions', label: 'Functions', icon: 'lucide:file-text' },
				{ id: 'changelog', label: 'Changelog', icon: 'lucide:history', children: [{ id: 'v2', label: 'Version 2' }] },
			],
		},
	])
	let current = $state('install')
	let last = $state('nothing yet')

	// The "server": it refuses to move what is under Changelog, to show a change coming back.
	async function save(op: TreeOp) {
		await new Promise((r) => setTimeout(r, 300))
		if (op.op === 'move' && op.id === 'v2') {
			last = 'Refused: Changelog pages stay put'
			return false
		}
		last = `Saved ${op.op}`
	}
</script>

<div class="flex flex-col gap-2">
	<div class="h-80 w-64 overflow-hidden rounded-lg border border-border bg-background">
		<Tree label="Docs nav" noun={['page', 'pages']} bind:tree {current} onopen={(n) => (current = n.id)} onchange={save} onrefused={(m) => (last = m)} />
	</div>
	<p class="m-0 text-label text-muted-foreground" aria-live="polite">Open: {current} · Last: {last}</p>
</div>
