<!--
  installFocusGlide: Tab along a toolbar and the ring travels from one button to the next. It
  listens on the whole document and the catalog doesn't install it, so this example installs it
  while it is on screen and takes it away again when you leave.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { GLIDE_REGION, installFocusGlide } from '@parasolui/ui/focus-glide'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import { Switch } from '@parasolui/ui/switch'
	import Code from '../../example/Code.svelte'

	let on = $state(true)
	$effect(() => installFocusGlide(document, { enabled: () => on }))

	const TOOLS: { label: string; icon: IconName }[] = [
		{ label: 'Bold', icon: 'lucide:bold' },
		{ label: 'Italic', icon: 'lucide:italic' },
		{ label: 'Underline', icon: 'lucide:underline' },
		{ label: 'Align left', icon: 'lucide:align-left' },
		{ label: 'List', icon: 'lucide:list' },
		{ label: 'Link', icon: 'lucide:link' },
	]
</script>

<div class="flex flex-col gap-3">
	<label class="flex items-center gap-2 text-label"><Switch bind:checked={on} aria-label="Glide the ring" />Glide the ring (<code>enabled</code>)</label>
	<div class="flex flex-wrap items-center gap-4">
		<div class="flex gap-1 rounded-md bg-background p-1.5" role="toolbar" aria-label="Formatting">
			{#each TOOLS as tool (tool.label)}
				<Button variant="ghost" size="icon-sm" aria-label={tool.label} {@attach shellTooltip(tool.label)}><ParasolIcon name={tool.icon} class="size-4" /></Button>
			{/each}
		</div>
		<div class="flex gap-2 rounded-md bg-background p-1.5" data-focus-glide>
			<Button size="sm" variant="secondary">Back</Button>
			<Button size="sm" variant="secondary">Skip</Button>
			<Button size="sm">Next</Button>
		</div>
	</div>
	<p class="m-0 text-label text-muted-foreground">Click the switch’s label, then press Tab several times. Inside the toolbar the ring slides from button to button, and again inside the second group, but it jumps between the two: a glide never leaves its region. Turn the switch off and every move is a jump. Reduced motion also makes it jump.</p>
	<Code
		code={`// Once, in the page's entry, after installFocusFit:
import { installFocusGlide } from '@parasolui/ui/focus-glide'

installFocusGlide(document, { enabled: () => settings.animations })

<!-- The ring glides inside a region: a toolbar, tab list, radio group, menu or listbox, or -->
<div data-focus-glide>…</div>`}
	/>
	<p class="m-0 text-caption text-subtle-foreground">GLIDE_REGION: <code>{GLIDE_REGION}</code></p>
</div>
