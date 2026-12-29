<!--
  A view's frame over its view model: the toolbar, the layout, the status line, and the settings
  panel (ViewSettings) docked at their end while it's open. ViewHost draws it; an app that keeps its
  own view model (the catalog's task lists, a project page's Tasks tab) draws it too, so every view
  has the same toolbar, settings and keys. Place it in a flex column that gives it the height.

    <div class="my-view"><ViewBody {vm} /></div>

  `children` replaces the layout (ViewHost's empty, loading and error states); `lead` is drawn at the
  toolbar's start, `end` at its end, and `onnew` adds its New button.
-->
<script lang="ts">
	import { untrack, type Snippet } from 'svelte'
	import type { ViewModel } from './view-model.svelte'
	import type { SavedViews } from './saved-views'
	import { layoutOf } from './layouts'
	import Toolbar from './toolbar/Toolbar.svelte'
	import StatusBar from './StatusBar.svelte'
	import BulkBar from './parts/BulkBar.svelte'
	import SettingsWait from './toolbar/SettingsWait.svelte'
	import { toolbarPanels } from './host-later'

	let {
		vm,
		views,
		lead,
		end,
		onnew,
		newLabel,
		searchPlaceholder,
		toolbar = 'full',
		tabs,
		sidebarToggle = true,
		rule,
		heading,
		busy = false,
		settingsDocked = true,
		children,
	}: {
		/** The view model the toolbar, layout and settings draw. */
		vm: ViewModel
		/** The source's saved views, for the toolbar's tabs and the settings panel. */
		views?: SavedViews
		/** Drawn at the toolbar's start. */
		lead?: Snippet
		/** Drawn at the toolbar's end, after ⋯. */
		end?: Snippet
		/** The toolbar's New button (last in it), and its label ('New'). */
		onnew?: () => void
		/** The New button's label. Default: 'New'. */
		newLabel?: string
		/** The search field's placeholder. Default: 'Find rows'. */
		searchPlaceholder?: string
		/** The toolbar's form: `full`, or `compact` (lead, search and Settings only). */
		toolbar?: 'full' | 'compact'
		/** The views as the toolbar's tabs (on by default in the full toolbar, off in the compact one); false when the app's sidebar lists them; `'none'` when the app draws its own switcher; `'settings'` to list them in the settings panel. */
		tabs?: boolean | 'none' | 'settings'
		/** The toolbar's button that shows a hidden sidebar; false when the app has its own. */
		sidebarToggle?: boolean
		/** The line under the toolbar. Default: on, unless the view has a heading. */
		rule?: boolean
		/** The view's heading: drawn here over every layout but a list, which has it at the top of its rows. The toolbar has no line under it then. */
		heading?: Snippet
		/** The rows are on their way (aria-busy on the layout). */
		busy?: boolean
		/** The settings panel docks beside the layout while it's open (`vm.settings`); false when the host shows it elsewhere (a page tab's popover). */
		settingsDocked?: boolean
		/** Drawn in place of the layout. */
		children?: Snippet
	} = $props()

	const Layout = $derived(layoutOf(vm.layout).component)

	/** Two or more rows are selected in a view whose app put the selection bar at its foot (as over a table's toolbar: one row shows none). */
	const footBar = $derived(vm.selectionBar === 'foot' && vm.sel.rows.length > 1 && !vm.sel.size)
	/** The bar takes its room from the rows: a selected row that stood where it comes up is brought back into view above it. */
	function clearRows(bar: HTMLElement) {
		const top = bar.getBoundingClientRect().top
		const bottom = bar.getBoundingClientRect().bottom
		const under = [...(vm.root?.querySelectorAll<HTMLElement>('[data-row-id][aria-selected="true"]') ?? [])].findLast((el) => {
			const at = el.getBoundingClientRect().bottom
			return at > top && at <= bottom + 1
		})
		const id = under?.dataset.rowId
		if (id) untrack((): void => void vm.reveal?.(id))
	}
</script>

<Toolbar {vm} {views} {lead} {end} {onnew} {newLabel} {searchPlaceholder} {toolbar} tabs={tabs === 'settings' ? 'none' : tabs} {sidebarToggle} rule={rule ?? !heading} />
<div class="dv-body">
	<div class="dv-main">
		{#if heading && vm.layout !== 'list'}<div class="dv-heading-bar">{@render heading()}</div>{/if}
		<div class="dv-layout" aria-busy={busy || undefined}>
			{#if children}{@render children()}{:else}{#key vm}<Layout {vm} />{/key}{/if}
		</div>
		<StatusBar {vm} />
		{#if footBar}<div class="dv-foot-bar" {@attach clearRows}><BulkBar {vm} foot /></div>{/if}
	</div>
	{#if vm.settings && settingsDocked && vm.viewSettings}{#if toolbarPanels.current}<toolbarPanels.current.ViewSettings {vm} {views} listsViews={tabs === 'settings'} />{:else}<SettingsWait />{/if}{/if}
</div>

<style>
	/* The layout and its status line, with the settings panel docked at their end. */
	.dv-body {
		position: relative;
		display: flex;
		flex: 1;
		min-height: 0;
	}
	.dv-main {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}
	/* On a phone the settings panel takes the view's place under the toolbar. */
	:global([data-stacked]) .dv-body > :global(.dv-settings) {
		position: absolute;
		inset: 0;
		z-index: 6;
		width: auto;
		border-inline-start: 0;
		/* The list's edges: a row's text on the page's gutter, its highlight 8px outside it, so the panel lines up with the rows it covers. */
		--dv-settings-gutter: calc(var(--parasol-gutter) - var(--parasol-space-2));
		--dv-settings-pad: var(--parasol-space-2);
	}
	.dv-foot-bar {
		flex: none;
	}
	/* The space a list's heading has round it (List.svelte .dv-heading). */
	.dv-heading-bar {
		flex: none;
		padding: var(--parasol-space-5) var(--parasol-gutter-end) var(--parasol-space-4) var(--parasol-gutter);
	}
	.dv-layout {
		position: relative;
		flex: 1;
		min-height: 0;
	}
</style>
