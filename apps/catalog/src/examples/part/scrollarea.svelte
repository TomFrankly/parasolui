<script lang="ts" module>
	export const also = ['part:scrollstop']
</script>

<script lang="ts">
	import { ScrollArea } from '@parasolui/ui/scroll-area'
	import { Tag } from '@parasolui/ui/tag'
	import { HUES } from '@parasolui/tokens/hues'

	const releases = Array.from({ length: 24 }, (_, i) => `Release ${24 - i}.0`)
</script>

<div class="flex flex-col gap-3">
	<ScrollArea class="h-40 max-w-xs rounded-lg border border-border">
		<div class="flex flex-col p-3">
			{#each releases as release (release)}
				<span class="py-1">{release}</span>
			{/each}
		</div>
	</ScrollArea>
	<ScrollArea orientation="horizontal" class="max-w-xs rounded-lg border border-border">
		<div class="flex w-max gap-1 p-3">
			{#each HUES as hue (hue)}<Tag {hue} label={hue} />{/each}
		</div>
	</ScrollArea>
	<p class="text-label text-muted-foreground">Scroll the list, or the row of tags sideways. The kit scrollbar shows while the pointer is over the area and takes no room from the content.</p>
</div>
