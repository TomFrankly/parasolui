<!--
  TreeList: a folder tree of 10,020 rows in a sidebar, every folder open. Only the rows near the
  view are in the page (the count under it says how many), however far it scrolls. Drag a file
  onto a folder to move it; ↑ ↓ → ← and typed letters reach rows that aren't drawn.
-->
<script lang="ts">
	import { Sidebar, SidebarItem, SidebarSection, TreeList, sidebarTree, type TreeDropZone } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { pathKeys } from '@parasolui/tree'
	import { SvelteSet } from 'svelte/reactivity'

	type Node = { id: string; title: string; kids?: Node[] }
	const FOLDERS = 20
	const FILES = 500
	const NAMES = ['Notes', 'Draft', 'Ideas', 'Budget', 'Plan', 'Letter', 'Recipe', 'Travel', 'Reading', 'Meeting']
	let roots = $state<Node[]>(
		Array.from({ length: FOLDERS }, (_, i) => ({
			id: `folder-${i + 1}`,
			title: `Folder ${String(i + 1).padStart(2, '0')}`,
			kids: Array.from({ length: FILES }, (_, j) => ({ id: `file-${i + 1}-${j + 1}`, title: `${NAMES[j % NAMES.length]} ${j + 1}` })),
		})),
	)
	const open = new SvelteSet<string>(Array.from({ length: FOLDERS }, (_, i) => `folder-${i + 1}`))
	let current = $state('file-1-1')
	let list = $state<TreeList<Node>>()
	/** Rows in the page now, against the rows that show. */
	let inPage = $state(0)
	/** The rows that show: each folder, and its files (or its "No files inside") while open. */
	const total = $derived(roots.reduce((n, r) => n + 1 + (open.has(r.id) ? Math.max(1, r.kids?.length ?? 0) : 0), 0))
	let box = $state<HTMLElement>()

	function parentOf(key: string): string | null {
		for (const r of roots) if (r.kids?.some((k) => k.id === key)) return r.id
		return null
	}
	/** A file dropped before, after or inside another row: moved there. */
	function drop(id: string, to: string, zone: TreeDropZone) {
		const from = roots.find((r) => r.kids?.some((k) => k.id === id))
		const node = from?.kids?.find((k) => k.id === id)
		if (!from?.kids || !node) return
		const into = zone === 'inside' ? roots.find((r) => r.id === to) : roots.find((r) => r.kids?.some((k) => k.id === to))
		if (!into?.kids) return
		from.kids = from.kids.filter((k) => k.id !== id)
		const at = zone === 'inside' ? 0 : into.kids.findIndex((k) => k.id === to) + (zone === 'after' ? 1 : 0)
		into.kids.splice(at, 0, node)
		open.add(into.id)
	}
	/** Opens the last folder and goes to its last file. */
	async function goToLast() {
		const last = roots[FOLDERS - 1].kids?.at(-1)?.id
		if (!last) return
		for (const k of pathKeys(last, parentOf)) open.add(k)
		current = last
		await list?.reveal(last, { focus: true })
	}
	// How many rows the page holds, after each redraw.
	$effect(() => {
		const el = box
		if (!el) return
		const count = () => (inPage = el.querySelectorAll('[data-tree-node]').length)
		count()
		const mo = new MutationObserver(count)
		mo.observe(el, { childList: true, subtree: true })
		return () => mo.disconnect()
	})
</script>

<div class="flex flex-col gap-2">
	<div class="flex h-96 w-fit overflow-hidden rounded-lg border border-border" bind:this={box}>
		<Sidebar label="Example file tree" collapsible={false} title="Files">
			<div {@attach sidebarTree({ drop, canDrop: (id, to, zone) => id.startsWith('file-') && (zone !== 'inside' || to.startsWith('folder-')), open: (id) => open.add(id) })}>
				<SidebarSection label="Folders">
					<TreeList
						bind:this={list}
						{roots}
						nodeKey={(n) => n.id}
						childrenOf={(n) => n.kids}
						expanded={(_, key) => open.has(key)}
						onexpand={(r, on) => (on ? open.add(r.key) : open.delete(r.key))}
						label={(n) => n.title}
						empty="No files inside"
					>
						{#snippet row(r, props)}
							<SidebarItem {...props} icon={r.node.kids ? 'lucide:folder' : 'lucide:file-text'} label={r.node.title} count={r.node.kids?.length} active={r.key === current} onclick={r.node.kids ? undefined : () => (current = r.key)} />
						{/snippet}
					</TreeList>
				</SidebarSection>
			</div>
		</Sidebar>
	</div>
	<div class="flex flex-wrap items-center gap-3">
		<Button variant="outline" size="sm" onclick={goToLast}>Go to last file</Button>
		<p class="m-0 text-label text-muted-foreground" data-testid="treelist-count">{inPage.toLocaleString('en-US')} rows in the page of {total.toLocaleString('en-US')}</p>
	</div>
</div>
