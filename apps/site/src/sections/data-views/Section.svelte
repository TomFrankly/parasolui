<!--
  The landing page's Data views section: the Database demo's artworks in a live view, and above it
  a switcher of five layouts (Table, Board, Gallery, List, Calendar), each its icon and name. The
  view keeps its own search and Settings (the compact toolbar), so its rows sort, filter, open in a
  side peek and drag on the board as in an app. It fills the box it's given.
  Its keys work only while focus is in it (`strayKeys={false}`), and its popups stay inside the box
  (the embedded DesktopShell).
-->
<script lang="ts">
	import { ViewHost, LAYOUTS } from '@parasolui/views'
	import type { ViewKind } from '@parasolui/views/core'
	import { DesktopShell, SegmentedControl } from '@parasolui/ui/desktop'
	import { artworkSource, artworkViews } from './artworks'

	const ORDER: ViewKind[] = ['table', 'board', 'gallery', 'list', 'calendar']
	const options = ORDER.map((id) => {
		const l = LAYOUTS.find((x) => x.id === id)!
		return { value: id, label: l.label, icon: l.icon }
	})

	const source = artworkSource()
	const all = $state(artworkViews())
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
	/** The width (px) below which the five names don't fit: icons only, each name in its tooltip. */
	const NAMES_FIT = 480
	// Hovering an option starts loading its layout's code, so the switch draws at once.
	const preload = (id: string) => LAYOUTS.find((l) => l.id === id)?.preload()
</script>

<!-- The shell holds the switcher too, so its tooltips and the view's popups share one host kept inside the box. -->
<div class="dv-section" bind:clientWidth={width}>
	<DesktopShell fill="parent" embedded style="background: none">
		<div class="dv-section-column">
			<div class="dv-section-switch" role="presentation" onpointerover={(e) => preload((e.target as Element).closest<HTMLElement>('[data-value]')?.dataset.value ?? '')}>
				<SegmentedControl value={shown.kind} onchange={go} label="Layout" {options} labels={width && width < NAMES_FIT ? 'hide' : 'show'} fit={false} />
			</div>
			<div class="dv-section-frame bg-background text-foreground">
				{#if started}
					<ViewHost {source} view={shown} toolbar="compact" history="none" strayKeys={false} paneId="" viewMin={320} />
				{/if}
			</div>
		</div>
	</DesktopShell>
</div>

<style>
	.dv-section {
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
		gap: var(--parasol-space-3);
		min-width: 0;
		min-height: 0;
	}
	.dv-section-switch {
		display: flex;
		justify-content: center;
		flex: none;
	}
	.dv-section-frame {
		position: relative;
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 0;
		flex-direction: column;
		overflow: hidden;
		border: 1px solid var(--parasol-edge-hair);
		border-radius: var(--parasol-radius-12);
	}
	/* The view fills the frame. */
	.dv-section-frame > :global(*) {
		flex: 1;
		min-width: 0;
		min-height: 0;
	}
</style>
