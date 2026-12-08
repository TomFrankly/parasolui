<!-- TagList: the same eight tags with room for all, in a narrow box (what fits, then "+N"), and wrapping. -->
<script lang="ts">
	import { TagList, type TagItem } from '@parasolui/ui/value'

	const items: TagItem[] = [
		{ label: 'Design', hue: 'teal' },
		{ label: 'Urgent', hue: 'orange' },
		{ label: 'Work', hue: 'blue' },
		{ label: 'Research', hue: 'purple' },
		{ label: 'Bug', hue: 'red' },
		{ label: 'Writing', hue: 'green' },
		{ label: 'Later', hue: 'gray' },
		{ label: 'Customer', hue: 'pink' },
	]
</script>

<div class="flex flex-col items-start gap-4">
	<div class="flex w-full max-w-2xl flex-col gap-1.5">
		<span class="text-label text-muted-foreground">Wide: all of them fit</span>
		<div class="rounded-md border border-border p-2"><TagList {items} /></div>
	</div>
	<div class="flex w-56 flex-col gap-1.5">
		<span class="text-label text-muted-foreground">Narrow: what fits, then +N (hover it)</span>
		<div class="rounded-md border border-border p-2" data-testid="taglist-narrow"><TagList {items} /></div>
	</div>
	<div class="flex w-56 flex-col gap-1.5">
		<span class="text-label text-muted-foreground">Wrapping</span>
		<div class="rounded-md border border-border p-2"><TagList {items} wrap /></div>
	</div>
</div>
