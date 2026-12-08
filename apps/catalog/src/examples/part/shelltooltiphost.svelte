<!-- ShellTooltipHost: the one tooltip DesktopShell mounts. The catalog already has it, so the button below just uses it. -->
<script module lang="ts">
	export const also = ['flourish:tooltip-grouping']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Code from '../../example/Code.svelte'

	const close = '</' + 'script>'
	const code = `<script lang="ts">
	import { ShellTooltipHost, shellTooltip } from '@parasolui/ui/desktop'
	let root = $state<HTMLElement | null>(null)
${close}

<!-- Only for a window with no DesktopShell: DesktopShell mounts its own. -->
<div bind:this={root}>
	<Button aria-label="Reload" {@attach shellTooltip({ text: 'Reload', keys: '⌘R' })}>…</Button>
	<ShellTooltipHost {root} />
</div>`
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-2">
		<Button size="sm" variant="secondary" {@attach shellTooltip({ text: 'Reload the page', keys: '⌘R' })}><ParasolIcon name="lucide:refresh-cw" />Reload</Button>
		<Button size="sm" variant="secondary" {@attach shellTooltip('Copy a link to this entry')}><ParasolIcon name="lucide:link" />Copy link</Button>
	</div>
	<p class="caption">
		Rest on a button. The tip you see is drawn by the catalog’s one host, which DesktopShell mounted: it stays mounted and moves between triggers.
		It shows only tips whose trigger is inside its <code>root</code>, so two shells side by side keep their own.
	</p>
	<Code {code} />
</div>

<style>
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	code {
		font-family: var(--parasol-font-mono);
	}
</style>
