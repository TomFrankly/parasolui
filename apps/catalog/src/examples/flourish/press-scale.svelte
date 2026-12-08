<!-- Press feedback: on in the kit (press-scale.css). The switch turns it off page-wide. Press and hold a button. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Switch } from '@parasolui/ui/switch'
	import { setFlourishFlags } from '@parasolui/ui/flourish/flag.svelte'

	let on = $state(true)
	// Page-wide while this example is open, like a host's preview: off lists the piece in
	// <html data-parasol-flourish-off>, which switches its stylesheet off.
	$effect(() => {
		setFlourishFlags({ 'press-scale': on })
		return () => setFlourishFlags({})
	})
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={on} aria-label="Press feedback" />Press feedback</label>
	<div class="scene">
		<Button>Save changes</Button>
		<Button variant="secondary">Cancel</Button>
		<Button variant="outline" size="sm">Export</Button>
		<Button variant="ghost" size="icon-sm" aria-label="Copy"><ParasolIcon name="lucide:copy" class="size-4" /></Button>
		<Button variant="ghost" size="icon-xs" aria-label="Delete"><ParasolIcon name="lucide:trash-2" /></Button>
	</div>
	<p class="caption">
		Press and hold a button. On, it dips to 97% (the two small icon buttons to 92%) and springs back when you let go. The kit loads <code>press-scale.css</code>, so this is on everywhere; the switch turns it off for the whole page while this example is open.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.scene {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--parasol-space-2);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
