<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import { Separator } from '@parasolui/ui/separator'

	const text: { icon: IconName; label: string }[] = [
		{ icon: 'lucide:bold', label: 'Bold' },
		{ icon: 'lucide:italic', label: 'Italic' },
		{ icon: 'lucide:underline', label: 'Underline' },
	]
	const insert: { icon: IconName; label: string }[] = [
		{ icon: 'lucide:link', label: 'Link' },
		{ icon: 'lucide:image', label: 'Image' },
	]
</script>

{#snippet group(items: { icon: IconName; label: string }[])}
	{#each items as item (item.label)}
		<Button size="icon-sm" variant="ghost" aria-label={item.label} {@attach shellTooltip(item.label)}><ParasolIcon name={item.icon} class="size-4" /></Button>
	{/each}
{/snippet}

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-start gap-6">
		<div class="flex w-48 flex-col gap-2">
			<span class="text-label text-muted-foreground">Default, horizontal</span>
			<span>Account</span>
			<Separator />
			<span>Billing</span>
		</div>
		<div class="flex flex-col gap-2">
			<span class="text-label text-muted-foreground">Default, vertical</span>
			<div class="flex items-center gap-3">
				<span>Docs</span>
				<Separator orientation="vertical" />
				<span>Support</span>
			</div>
		</div>
	</div>
	<div class="flex flex-wrap items-start gap-6">
		<div class="flex flex-col gap-2">
			<span class="text-label text-muted-foreground">Rail, in a toolbar</span>
			<div class="flex items-center rounded-lg border border-border p-1">
				{@render group(text)}
				<Separator variant="rail" orientation="vertical" />
				{@render group(insert)}
			</div>
		</div>
		<div class="flex flex-col gap-2">
			<span class="text-label text-muted-foreground">Rail, in a sidebar rail</span>
			<div class="flex w-12 flex-col items-stretch gap-2 rounded-lg border border-border py-2">
				<div class="flex flex-col items-center gap-0.5">{@render group(text.slice(0, 2))}</div>
				<Separator variant="rail" />
				<div class="flex flex-col items-center gap-0.5">{@render group(insert)}</div>
			</div>
		</div>
	</div>
	<p class="text-label text-muted-foreground">The default line runs edge to edge. <code>variant="rail"</code> sits between groups of icon buttons: inset from the ends, with the same space on both sides.</p>
</div>
