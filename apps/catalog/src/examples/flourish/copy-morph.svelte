<!-- Copy → check: the kit CopyButton, with the copy-morph flag switched for the page while this example is open. -->
<script lang="ts">
	import { CopyButton } from '@parasolui/ui/copy-button'
	import { setFlourishFlags } from '@parasolui/ui/flourish/flag.svelte'
	import { Switch } from '@parasolui/ui/switch'

	const COMMAND = 'npm install @parasolui/ui'
	let on = $state(true)
	$effect(() => {
		setFlourishFlags({ 'copy-morph': on })
		return () => setFlourishFlags({})
	})
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={on} aria-label="Copy to check" />Copy → check</label>
	<div class="flex items-center justify-between gap-2 rounded-lg border border-border py-1 pr-1 pl-3">
		<code class="command">{COMMAND}</code>
		<CopyButton text={COMMAND} label="Copy the command" />
	</div>
	<p class="caption">
		Click the copy button. On, the copy icon shrinks away and a check draws itself in its place, then it turns back after 1.5 seconds (a red x
		draws if the browser refuses the copy). Off, the icon stays as it is. The kit ships this flag on. The switch sets the real
		<code>copy-morph</code> flag, for the whole page, while this example is open.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.command {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-body);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
