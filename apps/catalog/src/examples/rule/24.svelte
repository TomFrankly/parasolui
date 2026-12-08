<!--
  Rule 24: Tab through a button, a field, a switch, a segmented control and rows in a clipping
  box. One side breaks the ring three ways; the other is the kit's one ring on every control.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { Input } from '@parasolui/ui/input'
	import { Switch } from '@parasolui/ui/switch'
	import Compare from '../../example/Compare.svelte'
	import { press } from '../../press'
	import Broken from './24.dont.svelte'

	const ROWS = ['Inbox', 'Drafts']
	const VIEWS = [
		{ value: 'list', label: 'List' },
		{ value: 'board', label: 'Board' },
	]
	let name = $state('')
	let sync = $state(true)
	let view = $state('list')
	let picked = $state('Inbox')
</script>

<Compare
	dontNote="Click Save, then press Tab, and ⇧Tab to come back. On Save nothing shows where focus is. Share draws its own thick halo in another color. The rows’ ring is drawn outside them, so the box cuts it off."
	okNote="Click Save, then keep pressing Tab, and ⇧Tab to come back. The same ring, one color and one width, lands on the button, the switch, the segment and each row: outside a control that has room, inside the segment and the rows, where a box would clip it. The text field shows its halo instead (rule 8), on a click too."
>
	{#snippet dont()}<Broken />{/snippet}
	{#snippet ok()}
		<div class="stack">
			<div class="line">
				<Button size="sm" variant="secondary">Save</Button>
				<div class="field"><Input bind:value={name} placeholder="Name" aria-label="Name" /></div>
			</div>
			<div class="line">
				<label class="toggle"><Switch bind:checked={sync} aria-label="Sync" />Sync</label>
				<SegmentedControl bind:value={view} label="View" options={VIEWS} />
			</div>
			<div class="clip" role="listbox" aria-label="Folders">
				{#each ROWS as row (row)}
					<div class="row parasol-focus-inset" role="option" tabindex="0" aria-selected={row === picked} {@attach press(() => (picked = row))}>{row}</div>
				{/each}
			</div>
		</div>
	{/snippet}
</Compare>

<style>
	.stack {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--parasol-space-3);
	}
	.field {
		flex: 1;
		min-width: 0;
	}
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	/* A box that clips, like a scroller or a card: a ring outside a row would be cut off here. */
	.clip {
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border-radius: var(--parasol-radius-8);
		background: var(--card);
	}
	.row {
		display: flex;
		align-items: center;
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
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
</style>
