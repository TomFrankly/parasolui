<!-- One tree in two lists, one of them `immutable`, for TreeList.immutable.test.ts. `drew` hears each row's label as it's drawn. -->
<script lang="ts">
	import type { TreeNode } from '@parasolui/tree'
	import type { ReactiveTree } from '@parasolui/tree/svelte'
	import type { SvelteSet } from 'svelte/reactivity'
	import SidebarItem from './SidebarItem.svelte'
	import SidebarSection from './SidebarSection.svelte'
	import TreeList from './TreeList.svelte'

	let { tree, open, at, drew = () => {} }: { tree: ReactiveTree; open: SvelteSet<string>; at: { page: string | null }; drew?: (immutable: boolean, key: string) => void } = $props()
	const titleOf = (n: TreeNode, immutable: boolean) => (drew(immutable, n.id), n.title)
</script>

{#each [false, true] as immutable (immutable)}
	<div data-testid={immutable ? 'immutable' : 'plain'}>
		<SidebarSection>
			<TreeList
				roots={tree.children(null)}
				nodeKey={(n) => n.id}
				childrenOf={(n) => tree.children(n.id)}
				hasChildren={(n) => tree.hasChildren(n.id)}
				expanded={(_, key) => open.has(key)}
				expandable={(n) => n.kind === 'page'}
				onexpand={(r, on) => (on ? open.add(r.key) : open.delete(r.key))}
				empty="No pages inside"
				{immutable}
			>
				{#snippet row(r, props)}
					<SidebarItem {...props} label={titleOf(r.node, immutable)} count={tree.children(r.key).length} active={r.key === at.page} />
				{/snippet}
			</TreeList>
		</SidebarSection>
	</div>
{/each}
