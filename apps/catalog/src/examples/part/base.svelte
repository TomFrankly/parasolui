<!-- Base icons: what is in the set (by Iconify prefix), and how an app registers the ones it uses. -->
<script lang="ts">
	import { formatCount } from '@parasolui/ui/text'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import type { IconName } from '@parasolui/ui/icon'
	import base from '@parasolui/ui/icons/base.json'
	import Code from '../../example/Code.svelte'

	const NAMES = Object.keys(base) as IconName[]
	/** Each prefix (lucide, simple-icons…) with its icons. */
	const byPrefix = new Map<string, IconName[]>()
	for (const name of NAMES) {
		const prefix = name.split(':')[0] ?? ''
		byPrefix.set(prefix, [...(byPrefix.get(prefix) ?? []), name])
	}
	const SETS = [...byPrefix].map(([prefix, names]) => ({ prefix, names })).sort((a, b) => b.names.length - a.names.length)
	const SHOWN = 8
</script>

<div class="flex flex-col gap-3">
	<div class="grid max-w-md grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-4 gap-y-1 text-label">
		{#each SETS as set (set.prefix)}
			<code>{set.prefix}:</code>
			<span class="text-end text-muted-foreground tabular-nums">{formatCount(set.names.length)}</span>
			<span class="flex flex-wrap items-center gap-1.5">
				{#each set.names.slice(0, SHOWN) as name (name)}<ParasolIcon {name} class="size-4" />{/each}
				{#if set.names.length > SHOWN}<span class="text-muted-foreground">…</span>{/if}
			</span>
		{/each}
	</div>
	<p class="m-0 text-label text-muted-foreground">{formatCount(NAMES.length)} icons as Iconify data. Import the file in your app’s icon module and register the ones you draw, so ParasolIcon never has to fetch one. The ParasolIcon page lists every name.</p>
	<Code
		code={`// src/app-icons.ts, named in vite.config.ts: parasol({ icons: 'src/app-icons.ts' })
import { addIcon } from '@iconify/svelte'
import base from '@parasolui/ui/icons/base.json'

const MINE = ['lucide:search', 'lucide:plus', 'lucide:x'] as const
for (const name of MINE) addIcon(name, base[name])

declare global {
	// Kit props typed IconName now take only these.
	interface ParasolIconNames extends Record<(typeof MINE)[number], true> {}
}`}
	/>
</div>
