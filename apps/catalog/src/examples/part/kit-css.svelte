<!-- kit.css: the [data-slot] rules that size and colour kit parts, and the one hover fill of icon buttons. -->
<script lang="ts">
	import { Badge } from '@parasolui/ui/badge'
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import { Switch } from '@parasolui/ui/switch'
	import Code from '../../example/Code.svelte'

	const TOOLS: { label: string; icon: IconName }[] = [
		{ label: 'Sidebar', icon: 'lucide:panel-left' },
		{ label: 'Previous', icon: 'lucide:chevron-left' },
		{ label: 'Next', icon: 'lucide:chevron-right' },
		{ label: 'More', icon: 'lucide:ellipsis' },
	]
	let on = $state(true)
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-4">
		<div class="flex gap-1">
			{#each TOOLS as t (t.label)}
				<Button variant="ghost" size="icon-sm" aria-label={t.label} {@attach shellTooltip(t.label)}><ParasolIcon name={t.icon} class="size-4" /></Button>
			{/each}
		</div>
		<Button size="sm" variant="secondary">Button</Button>
		<Badge variant="secondary">Badge</Badge>
		<Switch bind:checked={on} aria-label="Switch" />
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">Move the pointer along the icon buttons: one hover fill for all of them (<code>--parasol-icon-hover-bg</code>). The sizes and corners of the button, the badge and the switch are its <code>[data-slot]</code> rules.</p>
	<Code
		code={`/* parasol.css imports it for you. On its own, after the tokens: */
@import '@parasolui/tokens/shadcn';
@import '@parasolui/ui/styles/kit.css';`}
	/>
</div>
