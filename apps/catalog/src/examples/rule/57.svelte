<!-- Rule 57: flip the switch. One toolbar drops the tools that need a selection; the other greys them and says why. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import { Switch } from '@parasolui/ui/switch'
	import Compare from '../../example/Compare.svelte'

	let selected = $state(true)
	const TOOLS: { label: string; icon: IconName; needs: boolean }[] = [
		{ label: 'New', icon: 'lucide:plus', needs: false },
		{ label: 'Copy', icon: 'lucide:copy', needs: true },
		{ label: 'Delete', icon: 'lucide:trash-2', needs: true },
		{ label: 'Settings', icon: 'lucide:settings', needs: false },
	]
</script>

<label class="toggle"><Switch bind:checked={selected} aria-label="A row is selected" />A row is selected</label>

<Compare dontNote="With nothing selected, Copy and Delete vanish. Settings jumps under the pointer, and nothing says those tools exist." okNote="Copy and Delete stay in place, grayed, and their tooltips say what they are waiting for.">
	{#snippet dont()}
		<div class="bar">
			{#each TOOLS.filter((t) => selected || !t.needs) as t (t.label)}
				<Button variant="ghost" size="icon-sm" aria-label={t.label} {@attach shellTooltip(t.label)}><ParasolIcon name={t.icon} class="size-4" /></Button>
			{/each}
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="bar">
			{#each TOOLS as t (t.label)}
				{@const off = t.needs && !selected}
				<span {@attach shellTooltip(off ? `${t.label}: select a row first` : t.label)}>
					<Button variant="ghost" size="icon-sm" aria-label={t.label} disabled={off}><ParasolIcon name={t.icon} class="size-4" /></Button>
				</span>
			{/each}
		</div>
	{/snippet}
</Compare>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		margin-bottom: var(--parasol-space-3);
		font-size: var(--parasol-type-body);
	}
	.bar {
		display: flex;
		justify-content: center;
		gap: var(--parasol-space-1);
	}
</style>
