<!-- Focus ring that follows: the kit's stock ring on real controls. Token-driven and always on, so there is no switch. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Input } from '@parasolui/ui/input'
	import { Switch } from '@parasolui/ui/switch'
	import { press } from '../../press'

	const ROWS = ['Inbox', 'Drafts', 'Archive']
	let picked = $state('Inbox')
	let notify = $state(true)

	// The ring's tokens as this page resolves them.
	let ring = $state({ width: '', offset: '', inset: '' })
	$effect(() => {
		const s = getComputedStyle(document.documentElement)
		ring = {
			width: s.getPropertyValue('--parasol-focus-ring-width').trim(),
			offset: s.getPropertyValue('--parasol-focus-ring-offset').trim(),
			inset: s.getPropertyValue('--parasol-focus-ring-offset-inset').trim(),
		}
	})
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-3">
		<Button size="sm">Save</Button>
		<Button size="sm" variant="outline">Cancel</Button>
		<Switch bind:checked={notify} aria-label="Notify me" />
		<Input class="w-40" placeholder="A text field" aria-label="A text field" />
	</div>
	<div class="flex max-w-xs flex-col overflow-hidden rounded-lg border border-border" role="listbox" aria-label="Folders">
		{#each ROWS as row (row)}
			<div class="row parasol-focus-inset" role="option" tabindex="0" aria-selected={picked === row} {@attach press(() => (picked = row))}>{row}</div>
		{/each}
	</div>
	<p class="caption">
		Click Save, then press Tab to walk through. The buttons and the switch draw the ring outside, with a gap. The rows sit flush in a box that
		clips, so they draw it inside. {#if ring.width}Here the ring is {ring.width} wide, {ring.offset} out, or {ring.inset} when inside.{/if} It is the kit’s stock
		look, from the <code>--parasol-focus-ring</code> tokens: on in this catalog, with nothing to switch.
	</p>
</div>

<style>
	.row {
		display: flex;
		align-items: center;
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		font-size: var(--parasol-type-body);
		cursor: pointer;
		&:hover:not([aria-selected='true']) {
			background: var(--parasol-tint-hover);
		}
		&[aria-selected='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
