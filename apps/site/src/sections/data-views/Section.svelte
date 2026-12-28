<!--
  The landing page's Data views section: Parasol Bench's data in a live view (the dataset a visitor
  picks in the toolbar, artworks first: datasets.svelte.ts), and above it
  a switcher of five layouts (Table, Board, Gallery, List, Calendar), each its icon and name (a
  dropdown under 480px wide). The
  view keeps its own search and Settings (the compact toolbar), so its rows sort, filter, open in a
  side peek and drag on the board as in an app. It fills the box it's given.
  Its keys work only while focus is in it (`strayKeys={false}`), and its popups stay inside the box
  (the embedded DesktopShell).
-->
<script lang="ts">
	import { ViewHost, LAYOUTS } from '@parasolui/views'
	import type { ViewKind } from '@parasolui/views/core'
	import { DesktopShell, SegmentedControl } from '@parasolui/ui/desktop'
	import * as Select from '@parasolui/ui/select'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { DATA, Datasets } from './datasets.svelte'
	import DatasetBar from './DatasetBar.svelte'

	const ORDER: ViewKind[] = ['table', 'board', 'gallery', 'list', 'calendar']
	const options = ORDER.map((id) => {
		const l = LAYOUTS.find((x) => x.id === id)!
		return { value: id, label: l.label, icon: l.icon }
	})

	// The dataset picked in the toolbar's Dataset menu (DatasetBar), fetched as the section mounts.
	const data = new Datasets()
	const all = $derived(data.views)
	// Each layout has a view of its own (its id is the layout's), tuned for it. The switcher shows
	// the layout on screen, so a layout picked in the view's Settings shows there too; picking a
	// button goes to that button's view, in that layout.
	let current = $state<ViewKind>('table')
	const shown = $derived(all.find((v) => v.id === current) ?? all[0])
	function go(kind: ViewKind) {
		const v = all.find((x) => x.id === kind)
		if (!v) return
		v.kind = kind
		current = kind
	}

	// A narrow box (a phone) starts on the Gallery: a table's columns don't fit there.
	let width = $state(0)
	let started = $state(false)
	$effect(() => {
		if (started || !width) return
		if (width < 600) current = 'gallery'
		started = true
	})
	const now = $derived(options.find((o) => o.value === shown.kind) ?? options[0])
	// Hovering an option starts loading its layout's code, so the switch draws at once.
	const preload = (id: string) => LAYOUTS.find((l) => l.id === id)?.preload()
</script>

<!-- The page's box draws the border and corners. The switcher is inside the shell so its tooltips
     (the names, when only icons fit) draw through the shell's tooltip host, which shows only its own
     parts'; the view's popups stay inside the shell's box. -->
<div class="dv-section" bind:clientWidth={width}>
	<DesktopShell fill="parent" embedded style="background: none">
		<div class="dv-section-column">
			<!-- The section's controls, apart from the view below: a page that freezes the view on a phone keeps these working.
			     It's the example's top bar (data-x-bar): full screen, the page's Back button sits at its start (page/expand.ts). -->
			<div class="dv-section-switch" data-section-controls data-x-bar role="presentation" onpointerover={(e) => preload((e.target as Element).closest<HTMLElement>('[data-value]')?.dataset.value ?? '')}>
				<!-- Wide: the five layouts side by side. Narrow (the container query below): the same choice as a dropdown. -->
				<div class="dv-switch-wide">
					<SegmentedControl value={shown.kind} onchange={go} label="Layout" {options} fit={false} />
				</div>
				<div class="dv-switch-narrow">
					<Select.Root type="single" value={shown.kind} onValueChange={(v) => go(v as ViewKind)} onOpenChange={(open) => open && LAYOUTS.forEach((l) => l.preload())}>
						<Select.Trigger size="sm" aria-label="Layout" data-testid="layout-select">
							<ParasolIcon name={now.icon} />{now.label}
						</Select.Trigger>
						<Select.Content align="center">
							{#each options as o (o.value)}
								<Select.Item value={o.value} label={o.label}>
									{#snippet children()}<ParasolIcon name={o.icon} /><span>{o.label}</span>{/snippet}
								</Select.Item>
							{/each}
						</Select.Content>
					</Select.Root>
				</div>
			</div>
			<div class="dv-section-frame bg-background text-foreground">
				{#if started}
					{#key data.source}
						<ViewHost source={data.source} loading={!data.ready} view={shown} toolbar="compact" history="none" strayKeys={false} paneId="" viewMin={320} container="parent" lead={DATA ? lead : undefined} />
					{/key}
				{/if}
				{#snippet lead()}<DatasetBar {data} narrow={width < 600} />{/snippet}
			</div>
		</div>
	</DesktopShell>
</div>

<style>
	.dv-section {
		container-type: inline-size;
		display: flex;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
	}
	.dv-section-column {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
	}
	/* The switcher's strip across the top of the box, like a window's toolbar (the Shell section's). */
	.dv-section-switch {
		display: flex;
		flex: none;
		justify-content: center;
		min-width: 0;
		padding: var(--parasol-space-2);
		border-bottom: 1px solid var(--border-subtle);
		/* The page's control height and label size, not the shell's desktop ones, so this switcher is
		   the Shell section's size (that one sits outside its shell); a finger's 44px on a touch screen. */
		--parasol-control-h-md: max(var(--parasol-space-9), var(--parasol-finger, 0px));
		--parasol-type-label: var(--parasol-font-size-12);
	}
	/* Both forms are the strip's one height, so swapping them never moves the view. */
	.dv-switch-wide,
	.dv-switch-narrow {
		display: flex;
		align-items: center;
		height: var(--parasol-control-h-md);
	}
	.dv-switch-narrow {
		display: none;
	}
	/* Too narrow for five names: the dropdown, the chosen layout's icon and name on its button. */
	@container (width < 30rem) {
		.dv-switch-wide {
			display: none;
		}
		.dv-switch-narrow {
			display: flex;
		}
	}
	.dv-section-frame {
		position: relative;
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 0;
		flex-direction: column;
		overflow: hidden;
		/* The view's bars (its toolbar, the filter row) keep their edges on the layouts' own content
		   edge (a gallery's cards, a board's columns, a list's rows: each pads by space-4), not the
		   shell's wider page gutter, so a bar's first box lines up with the cards under it. */
		--parasol-bar-gutter: var(--parasol-space-4);
		--parasol-bar-gutter-end: var(--parasol-space-4);
	}
	/* The view fills the frame. */
	.dv-section-frame > :global(*) {
		flex: 1;
		min-width: 0;
		min-height: 0;
	}
</style>
