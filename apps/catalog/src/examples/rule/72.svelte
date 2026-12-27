<!--
  Rule 72: text on the fills components put under it, drawn in the picked theme. The table is the
  on-fill check's own findings for the pairs in the scene, and the tightest pair in the theme.
-->
<script lang="ts">
	import { themeInfo, type Theme } from '@parasolui/tokens/themes'
	import { Button } from '@parasolui/ui/button'
	import { BAR_STEPS, SegmentedControl, StatusBadge, provideBarStep } from '@parasolui/ui/desktop'
	import { fitBar } from '@parasolui/ui/toolbar'
	import { ShortcutKeys } from '@parasolui/ui/shortcut-keys'
	import { checks } from '../../checks.svelte'
	import { press } from '../../press'

	const PICKS = [
		{ value: 'everforestLight', label: 'Everforest', short: 'Light', icon: 'lucide:sun', title: 'Everforest Light' },
		{ value: 'everforestDark', label: 'Everforest Dark', short: 'Dark', icon: 'lucide:moon', title: 'Everforest Dark' },
		{ value: 'highContrastLight', label: 'High Contrast', short: 'Contrast', icon: 'lucide:contrast', title: 'High Contrast Light' },
	] as const satisfies { value: Theme; label: string; short: string; icon: string; title: string }[]
	let picked = $state<Theme>('everforestLight')
	// The theme switcher steps down to short labels, then icons, where the column is narrow (rule 58).
	let step = $state(0)
	provideBarStep(() => step)

	const ROWS = [
		{ id: 'inbox', name: 'Inbox', meta: '12' },
		{ id: 'drafts', name: 'Drafts', meta: '3' },
		{ id: 'sent', name: 'Sent', meta: '48' },
	]
	let chosen = $state('drafts')

	/** The pairs you can see in the scene: what it is, the text token, the fill it sits on. */
	const SEEN = [
		{ what: 'Selected row, its name', token: 'text.foreground-strong', on: 'surface.tint-active@surface.bg-0' },
		{ what: 'Selected row, its count', token: 'text.muted-foreground', on: 'surface.tint-active@surface.bg-0' },
		{ what: 'Hovered row', token: 'text.foreground', on: 'surface.tint-hover@surface.bg-0' },
		{ what: 'Secondary button', token: 'button.secondary-foreground', on: 'button.secondary' },
		{ what: 'Key chip', token: 'kbd.foreground', on: 'surface.tint-hover@surface.bg-0' },
		{ what: 'Status pill', token: 'status.ok', on: 'self*0.12@surface.bg-0' },
	]
	const pairs = $derived(checks.now.filter((f) => f.check === 'on-fill' && f.theme === picked && f.got !== undefined && f.min !== undefined))
	const seen = $derived(SEEN.map((s) => ({ ...s, found: pairs.find((f) => f.token === s.token && f.on === s.on) })).filter((s) => s.found))
	const tightest = $derived([...pairs].sort((a, b) => a.got! / a.min! - b.got! / b.min!)[0])
	const two = (n: number) => (Math.floor(n * 100) / 100).toFixed(2)
</script>

<div class="top" {@attach fitBar({ steps: BAR_STEPS, step: () => step, set: (n) => (step = n) })}><SegmentedControl bind:value={picked} label="Theme" options={[...PICKS]} /></div>

<div class="split grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]">
	<div class="scene ui-lab-{picked}" style:color-scheme={themeInfo[picked].scheme}>
		<div class="list" role="listbox" aria-label="Folders">
			{#each ROWS as row (row.id)}
				<div class="row parasol-focus-inset" role="option" tabindex="0" aria-selected={row.id === chosen} {@attach press(() => (chosen = row.id))}>
					<span class="name">{row.name}</span><span class="meta">{row.meta}</span>
				</div>
			{/each}
		</div>
		<div class="line">
			<Button size="sm" variant="secondary">Archive</Button>
			<ShortcutKeys always keys="⌘E" />
			<StatusBadge tone="ok" label="Synced" />
		</div>
	</div>
	<div class="read">
		{#each seen as s (s.what)}
			<div class="pair"><span>{s.what}</span><span class="num">{two(s.found!.got!)} <span class="floor">≥ {s.found!.min}</span></span></div>
		{/each}
	</div>
</div>

<p class="caption leading-snug">
	Point at a row and select one: the text sits on a wash, not on the page. Each ratio is measured on that fill, with its floor.
	{#if tightest}Of {pairs.length} text-on-fill pairs in {themeInfo[picked].label}, the tightest is <code>{tightest.token}</code> on <code>{tightest.on}</code>: {two(tightest.got!)} to 1, floor {tightest.min}.{/if}
</p>

<style>
	.top {
		display: flex;
		margin-bottom: var(--parasol-space-3);
	}
	.split {
		display: grid;
		align-items: center;
		gap: var(--parasol-space-3);
	}
	.scene {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
		min-width: 0;
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
		color: var(--foreground);
		box-shadow: inset 0 0 0 1px var(--border);
	}
	.list {
		display: flex;
		flex-direction: column;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-2);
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
			& .name {
				color: var(--foreground-strong);
			}
		}
	}
	.meta {
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--parasol-space-2);
	}
	.read {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		min-width: 0;
		font-size: var(--parasol-type-label);
	}
	.pair {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--parasol-space-2);
	}
	.num {
		flex: none;
		font-variant-numeric: tabular-nums;
	}
	.floor {
		color: var(--muted-foreground);
	}
	.caption {
		margin: var(--parasol-space-3) 0 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		text-wrap: pretty;
		overflow-wrap: anywhere;
	}
	code {
		font-family: var(--parasol-font-mono);
		font-size: var(--parasol-type-caption);
	}
</style>
