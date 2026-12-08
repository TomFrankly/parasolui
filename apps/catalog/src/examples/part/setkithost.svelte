<!-- setKitHost: nothing to run here. What an app can plug in, and what this page has plugged in right now. -->
<script lang="ts">
	import { kitHost } from '@parasolui/ui/host'
	import Code from '../../example/Code.svelte'

	const SLOTS = [
		{ name: 'os()', does: 'The OS that shortcut chips are drawn for', unset: 'The browser’s platform' },
		{ name: 'floatingRoom(placement)', does: 'Attached to popovers, selects, menus, the combobox and tooltips as they open', unset: 'Nothing' },
		{ name: 'dialogRoom()', does: 'Attached to a card dialog’s content when growCard is on', unset: 'Nothing' },
		{ name: 'dialogLayoutClass', does: 'An extra class on a card dialog’s layout box', unset: 'None' },
		{ name: 'animationDuration(kind)', does: '0 turns dialog motion off', unset: 'The tokens’ durations' },
		{ name: 'confirmTooltip(el, text)', does: 'CopyButton’s “Copied” tooltip', unset: 'No tooltip' },
		{ name: 'copyButtons()', does: 'False turns off the copy button on property values and table cells', unset: 'On' },
	]
	const set = Object.keys(kitHost())
</script>

<div class="flex flex-col gap-3">
	<div class="grid max-w-xl grid-cols-[auto_1fr_auto] gap-x-4 gap-y-1 text-label">
		<span class="text-caption text-subtle-foreground">Slot</span><span class="text-caption text-subtle-foreground">What it does</span><span class="text-caption text-subtle-foreground">Left unset</span>
		{#each SLOTS as slot (slot.name)}
			<code>{slot.name}</code><span>{slot.does}</span><span class="text-muted-foreground">{slot.unset}</span>
		{/each}
	</div>
	<p class="m-0 text-label text-muted-foreground">Call it once, before anything mounts, in an app that has to tell the kit something about where it runs: a browser extension’s popup that grows to fit a menu, say. Every slot is optional and a later call adds to an earlier one. A desktop tool doesn’t need it. This catalog has set {set.length ? set.join(', ') : 'none of them'}.</p>
	<Code
		code={`import { setKitHost } from '@parasolui/ui/host'

setKitHost({
	os: () => 'mac',
	// 0 means animations are off.
	animationDuration: () => (settings.animations ? undefined : 0),
})`}
	/>
</div>
