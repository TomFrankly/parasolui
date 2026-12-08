<script lang="ts" module>
	/** The palette is the registry made visible, so one example shows both. */
	export const also = ['part:actionregistry', 'part:search', 'part:listkey']
</script>

<!--
  Two palettes: the catalog's own ⌘K (its keys listed), and a demo one over made-up commands
  (palette-demo.svelte.ts) with everything the palette can show: pages with a preview pane, a page
  of tiles, a pinned first row, Recent (or Frequently used, `leadWith="used"`: the switch beside it),
  the selection's actions, aliases, no-match rows and a search page (Search documents) the button
  opens straight to, as ⌘⇧F would. Category colors (`hues`, Bifocal's command bar): each group's
  icons on a tile of its hue; the documents and the pinned row keep their plain icons, lined up.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ShortcutKeys from '@parasolui/ui/ShortcutKeys.svelte'
	import { bindingKeys } from '@parasolui/ui/actions'
	import { CommandPalette, SegmentedControl } from '@parasolui/ui/desktop'
	import { isMacOs } from '@parasolui/ui/shortcut-keys'
	import { Switch } from '@parasolui/ui/switch'
	import type { Hue } from '@parasolui/tokens/hues'
	import { actions, ui } from '../../ui.svelte'
	import { demo, paletteDemo } from '../../palette-demo.svelte'

	const mac = isMacOs()
	const withKeys = actions.list().filter((a) => a.keys?.length)
	const selections = [
		{ value: '0', label: 'Nothing' },
		{ value: '1', label: 'Cell 5' },
		{ value: '3', label: '3 cells' },
	]
	let selected = $state('0')
	const leads = [
		{ value: 'recent', label: 'Recent' },
		{ value: 'used', label: 'Frequently used', short: 'Frequent' },
	]
	let leadWith = $state<'recent' | 'used'>('recent')
	/** Each demo group's hue: Document teal (as Bifocal's Doc), Cells amber, Style violet. */
	const HUES: Record<string, Hue> = { Document: 'teal', Cells: 'amber', Style: 'violet' }
	let colored = $state(true)
	$effect(() => {
		demo.selected = Number(selected)
	})
</script>

<div class="flex flex-col gap-3">
	<div><Button size="sm" variant="secondary" onclick={() => (ui.palette = true)}>Open the palette</Button></div>
	<ul class="keys max-w-sm">
		{#each withKeys as a (a.id)}
			<li><span>{a.label}</span><ShortcutKeys keys={bindingKeys(a.keys![0], mac)} /></li>
		{/each}
	</ul>
	<div class="demo">
		<div class="flex flex-wrap items-center gap-3">
			<Button size="sm" variant="secondary" onclick={() => (demo.open = true)}>Open the demo palette</Button>
			<Button size="sm" variant="secondary" onclick={() => (demo.at = 'doc.search')}>Search documents</Button>
			<SegmentedControl bind:value={selected} label="Selected" options={selections} />
			<SegmentedControl bind:value={leadWith} label="Lead with" options={leads} />
			<label class="flex items-center gap-2 text-body">Category colors <Switch bind:checked={colored} /></label>
		</div>
		<p class="ran" aria-live="polite">{demo.ran ? `Ran: ${demo.ran}` : 'Try “Open a color”, “Pick a pattern”, “random”, “zebra”, or Search documents for “onboarding”. In the catalog’s own palette, Set theme… tries each theme as you move.'}</p>
	</div>
</div>
<CommandPalette bind:open={demo.open} bind:at={demo.at} actions={paletteDemo} placeholder="Search the demo commands" label="Demo palette" remember="parasol-catalog:palette-demo-recent" {leadWith} hues={colored ? HUES : undefined} />

<style>
	.keys {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.keys li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-4);
		min-height: var(--parasol-row-h);
		color: var(--muted-foreground);
	}
	.demo {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		padding-top: var(--parasol-space-3);
		border-top: 1px solid var(--border);
	}
	.ran {
		margin: 0;
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
</style>
