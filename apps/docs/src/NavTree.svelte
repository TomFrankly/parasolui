<!--
  A nav section's pages, with its groups (nav.json's `{ "group", "pages" }`) as rows that fold
  their pages, as Mintlify's nav does: a chevron that turns as the group opens, the pages under it
  indented along a guide line. A group opens with the page you're on inside it.
-->
<script lang="ts">
	import NavTree from './NavTree.svelte'
	import { reveal } from '@parasolui/ui/motion'
	import type { NavItem, NavPage } from 'virtual:docs'

	let { items, current, onpick }: { items: NavItem[]; current: string; onpick?: () => void } = $props()

	const has = (item: NavItem): boolean => ('group' in item ? item.items.some(has) : item.id === current)
	// Each group's open state, by its name; one holding the current page starts open.
	// svelte-ignore state_referenced_locally
	let open = $state<Record<string, boolean>>(Object.fromEntries(items.filter((i) => 'group' in i).map((g) => ['group' in g ? g.group : '', has(g)])))
</script>

<ul>
	{#each items as item ('group' in item ? `g:${item.group}` : item.id)}
		{#if 'group' in item}
			{@const id = `docs-nav-${item.group.toLowerCase().replace(/\W+/g, '-')}`}
			<li class="docs-nav-group" class:open={open[item.group]}>
				<!-- button-ok: a nav group's row, which folds its pages (Mintlify's), drawn as the nav's links are -->
				<button type="button" class="docs-nav-fold" aria-expanded={!!open[item.group]} aria-controls={id} onclick={() => (open[item.group] = !open[item.group])}>
					<span>{item.group}</span>
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
				</button>
				{#if open[item.group]}
					<div class="docs-nav-fold-body" {id} transition:reveal>
						<NavTree items={item.items} {current} {onpick} />
					</div>
				{/if}
			</li>
		{:else}
			{@const p = item as NavPage}
			<!-- link-ok: the docs' own nav (virtual:docs), not outside values -->
			<li><a href={p.href} aria-current={p.id === current ? 'page' : undefined} onclick={onpick}>{p.title}</a></li>
		{/if}
	{/each}
</ul>
