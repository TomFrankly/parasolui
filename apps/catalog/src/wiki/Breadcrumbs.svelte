<!--
  The open page's place in the tree, from the top: each page a button that opens it, the open one
  last. A deep page folds its middle into "…" (as Notion's), so the bar stays one line. With
  `showIcons` each crumb starts with its page's icon (as Notion's).
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { Icon } from '@parasolui/ui/icon-picker'
	import { pages } from './pages.svelte'
	import type { PageNode } from './tree'

	let { id, showIcons = false }: { id: string; /** Each crumb starts with its page's icon. */ showIcons?: boolean } = $props()

	/** The most crumbs shown before the middle folds. */
	const MAX = 4
	const path = $derived(pages.path(id))
	const shown = $derived<(PageNode | null)[]>(path.length > MAX ? [path[0], null, ...path.slice(-(MAX - 2))] : path)
	const folded = $derived(path.slice(1, path.length - (MAX - 2)).map((n) => n.title || 'Untitled').join(' / '))
</script>

<nav class="crumbs" aria-label="Breadcrumbs" data-testid="page-breadcrumbs">
	<ol>
		{#each shown as n, i (n?.id ?? 'fold')}
			{#if i > 0}<li class="sep" aria-hidden="true">/</li>{/if}
			<li class="crumb-li">
				{#if n}
					<Button variant="ghost" size="sm" class="crumb" aria-current={n.id === id ? 'page' : undefined} onclick={() => pages.go(n.id)}>{#if showIcons}<Icon value={n.icon} size="1rem" class="crumb-icon" data-testid="crumb-icon" />{/if}<span class="crumb-text">{n.title || 'Untitled'}</span></Button>
				{:else}
					<span class="crumb fold" {@attach shellTooltip(folded)}>…</span>
				{/if}
			</li>
		{/each}
	</ol>
</nav>

<style>
	.crumbs {
		min-width: 0;
		flex: 1;
		overflow: hidden;
	}
	ol {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-0-5);
		margin: 0;
		padding: 0;
		list-style: none;
		min-width: 0;
	}
	.crumb-li {
		display: flex;
		min-width: 0;
		flex: 0 1 auto;
	}
	.crumb-li:last-child {
		flex-shrink: 0;
		max-width: 50%;
	}
	.crumb-li :global(.crumb) {
		min-width: 0;
		max-width: 100%;
		font-weight: inherit;
		color: var(--muted-foreground);
	}
	.crumb-li :global(.crumb[aria-current='page']) {
		color: var(--foreground);
	}
	.crumb-li :global(.crumb-icon) {
		color: var(--muted-foreground);
	}
	.crumb-text {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.fold {
		display: inline-flex;
		align-items: center;
		height: var(--parasol-control-h-sm);
		padding: 0 var(--parasol-space-1-5);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		user-select: none;
	}
	.sep {
		flex: none;
		color: var(--subtle-foreground);
		font-size: var(--parasol-type-label);
		user-select: none;
	}
</style>
