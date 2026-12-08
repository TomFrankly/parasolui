<!-- Icon draws any icon value at the size of the text beside it: an icon from a set in its colour, an emoji, a picture. The same renderer for a page's title, the sidebar, breadcrumbs and a table's rows. -->
<script lang="ts">
	import { Icon } from '@parasolui/ui/icon-picker'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconValue } from '@parasolui/ui/icon-value'
	import { HARBOUR } from '../../sample-pictures'

	const pages: { title: string; icon: IconValue | string | null }[] = [
		{ title: 'Roadmap', icon: { type: 'icon', name: 'lucide:map', color: 'blue' } },
		{ title: 'Launch notes', icon: '🚀' },
		{ title: 'Harbor', icon: { type: 'picture', src: HARBOUR.src, title: 'Harbor' } },
		{ title: 'Inbox', icon: 'lucide:inbox' },
		{ title: 'Untitled', icon: null },
	]
</script>

<div class="flex flex-col gap-4">
	<h3 class="m-0 flex items-center gap-2 text-title font-semibold"><Icon value={pages[1].icon} size="1.75rem" />Launch notes</h3>
	<ul class="m-0 flex w-56 list-none flex-col gap-0.5 p-0">
		{#each pages as p (p.title)}
			<li class="flex h-7 items-center gap-2 rounded-md px-2 text-body">
				<Icon value={p.icon} size="1.125rem">
					{#snippet fallback()}<ParasolIcon name="lucide:file-text" class="size-4.5 text-muted-foreground" />{/snippet}
				</Icon>
				{p.title}
			</li>
		{/each}
	</ul>
</div>
