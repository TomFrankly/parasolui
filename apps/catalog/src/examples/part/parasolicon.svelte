<!-- ParasolIcon: one icon at the usual sizes, then every icon in the kit's base set, searchable. -->
<script lang="ts">
	import { formatCount, formatOf } from '@parasolui/ui/humanize'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import base from '@parasolui/ui/icons/base.json'
	import { Input } from '@parasolui/ui/input'
	import { searchScrollsToTop } from '@parasolui/ui/search-scroll'
	import { scrollStop } from '@parasolui/ui/desktop'

	const NAMES = Object.keys(base) as IconName[]
	const SIZES = [
		{ cls: 'size-3', px: 12 },
		{ cls: 'size-3.5', px: 14 },
		{ cls: 'size-4', px: 16 },
		{ cls: 'size-5', px: 20 },
		{ cls: 'size-6', px: 24 },
	]

	let query = $state('')
	const found = $derived.by(() => {
		const q = query.trim().toLowerCase()
		return q ? NAMES.filter((name) => name.includes(q)) : NAMES
	})
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-end gap-4">
		{#each SIZES as size (size.cls)}
			<span class="flex flex-col items-center gap-1 text-caption text-muted-foreground">
				<ParasolIcon name="lucide:search" class={size.cls} />
				{size.cls} · {size.px}px
			</span>
		{/each}
		<span class="flex flex-col items-center gap-1 text-caption text-primary-text">
			<ParasolIcon name="lucide:search" class="size-5" />
			takes the text color
		</span>
	</div>
	<div class="flex max-w-xs items-center gap-3">
		<Input bind:value={query} type="search" placeholder="Search the base icons" aria-label="Search the base icons" />
		<span class="flex-none text-label text-muted-foreground tabular-nums">{query.trim() ? formatOf(found.length, NAMES.length) : formatCount(NAMES.length)}</span>
	</div>
	<div class="grid max-h-44 grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] content-start gap-x-3 gap-y-0.5 overflow-y-auto rounded-md bg-background p-2 text-label parasol-focus-inset" {@attach searchScrollsToTop(query)} {@attach scrollStop()}>
		{#each found as name (name)}
			<span class="flex min-w-0 items-center gap-2 py-0.5"><ParasolIcon {name} class="size-4 flex-none" /><span class="truncate select-text">{name}</span></span>
		{:else}
			<span class="text-muted-foreground">No icon has “{query.trim()}” in its name.</span>
		{/each}
	</div>
	<p class="m-0 text-label text-muted-foreground">Type part of a name, such as “arrow”. Give ParasolIcon the name exactly as listed. Its size is a class and its color is the text color around it.</p>
</div>
