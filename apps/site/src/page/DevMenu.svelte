<!--
  The dev server's own menu (main.ts mounts it in dev only; a build has none of it): a button at the bottom
  right with Markup (the kit's markup mode, for typing over the page's words in place and copying
  the changes as one note for Claude) and the Look lab (LookLab.svelte, the design gallery's looks
  tried on this page).
-->
<script lang="ts">
	import { MarkupMode, markup, setMarkup } from '@parasolui/markup'
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { shellTooltip, ShellTooltipHost } from '@parasolui/ui/desktop'
	import LookLab from './LookLab.svelte'

	let root = $state<HTMLElement | null>(null)
	const OPEN = 'parasolui-site:look-lab-open'
	let labOpen = $state(localStorage.getItem(OPEN) === 'open')
	$effect(() => localStorage.setItem(OPEN, labOpen ? 'open' : 'closed'))
</script>

<MarkupMode app="Parasol UI landing page" />
<div class="lp-dev parasol-desktop" bind:this={root}>
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<Button {...props} variant="outline" size="sm" aria-label="Dev menu" {@attach shellTooltip('Dev menu')}>
					<ParasolIcon name="lucide:wrench" class="size-3.5" />Dev
				</Button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="end" side="top" class="min-w-56">
			<DropdownMenu.CheckboxItem bind:checked={() => markup.on, (on) => setMarkup(on)}>
				<ParasolIcon name="lucide:pencil-line" />Markup<DropdownMenu.Shortcut keys={['⌥', '⇧', 'M']} />
			</DropdownMenu.CheckboxItem>
			<DropdownMenu.CheckboxItem bind:checked={labOpen}>
				<ParasolIcon name="lucide:palette" />Look lab
			</DropdownMenu.CheckboxItem>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
	<LookLab bind:open={labOpen} />
	<ShellTooltipHost {root} />
</div>

<style>
	.lp-dev {
		position: fixed;
		right: var(--parasol-space-4);
		bottom: var(--parasol-space-4);
		z-index: 40;
	}
</style>
