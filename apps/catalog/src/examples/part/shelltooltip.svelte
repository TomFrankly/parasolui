<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { shellTooltip } from '@parasolui/ui/desktop'
</script>

<div class="flex flex-col gap-2">
	<div class="flex items-center gap-1">
		<Button size="icon-sm" variant="ghost" aria-label="Search" {@attach shellTooltip({ text: 'Search', keys: '/' })}><ParasolIcon name="lucide:search" class="size-4" /></Button>
		<Button size="icon-sm" variant="ghost" aria-label="Copy" {@attach shellTooltip('Copy')}><ParasolIcon name="lucide:copy" class="size-4" /></Button>
		<Button size="icon-sm" variant="ghost" aria-label="Settings" {@attach shellTooltip({ text: 'Settings', keys: '⌘,' })}><ParasolIcon name="lucide:settings" class="size-4" /></Button>
	</div>
	<span class="text-caption text-muted-foreground">Rest on one for 700ms; the next shows at once for 400ms after.</span>
</div>
