<!-- Focus ring that glides: a toolbar of kit Buttons. The catalog doesn't install the glide, so this example installs the real one while it is open. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { flag, setFlourishFlags } from '@parasolui/ui/flourish/flag.svelte'
	import { installFocusGlide } from '@parasolui/ui/focus-glide'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import { Switch } from '@parasolui/ui/switch'

	let on = $state(true)
	// The wiring focus-glide.ts asks of an app's entry: one listener, on while the flag is.
	$effect(() => installFocusGlide(document, { enabled: () => flag('focus-glide') }))
	$effect(() => {
		setFlourishFlags({ 'focus-glide': on })
		return () => setFlourishFlags({})
	})

	const TOOLS: { label: string; icon: IconName }[] = [
		{ label: 'Bold', icon: 'lucide:bold' },
		{ label: 'Italic', icon: 'lucide:italic' },
		{ label: 'Underline', icon: 'lucide:underline' },
		{ label: 'Link', icon: 'lucide:link' },
		{ label: 'Copy', icon: 'lucide:copy' },
	]
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={on} aria-label="Gliding focus ring" />Gliding focus ring</label>
	<div class="flex items-center gap-2" role="toolbar" aria-label="Formatting">
		{#each TOOLS as tool (tool.label)}
			<Button variant="outline" size="icon-sm" aria-label={tool.label} {@attach shellTooltip(tool.label)}><ParasolIcon name={tool.icon} class="size-4" /></Button>
		{/each}
	</div>
	<p class="caption">
		Click the first button, then press Tab a few times (Shift Tab goes back). On, the ring glides from one button to the next. Off, it jumps.
		It always jumps under reduced motion. The kit’s flag is on, but nothing in this catalog installs the glide, so this example installs the
		real <code>installFocusGlide</code> for the page while it is open, and the switch sets its flag.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
