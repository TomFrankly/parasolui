<!--
  The site's command bar: the kit's CommandPalette as an ordinary modal dialog over the whole
  window, on the site's actions (site-actions.ts). command-bar.ts mounts it once, the first time it
  is asked for (⌘K or Ctrl+K anywhere on the page, or the Command bar section's button), and opens
  and closes it through `show` and `toggle`. The palette hands focus back to what had it as it closes.

  Set theme… is the kit's gallery of theme cards, in the bar's own size (the palette keeps one size
  on every page; the cards scroll inside it), on the site's one theme state, so a pick restyles the
  page and every demo on it.
-->
<script lang="ts">
	import { tick } from 'svelte'
	import { CommandPalette, ShellTooltipHost } from '@parasolui/ui/desktop'
	import { siteActions } from './site-actions'

	let open = $state(false)
	let at = $state<string | null>(null)
	/** The open palette, which the tooltip host shows its back button's tip inside. */
	let root = $state<HTMLElement | null>(null)

	const actions = siteActions({
		openAt: (id) => {
			at = id
			open = true
		},
	})

	/** Search docs is there only when the header links to the docs (site-actions.ts). */
	const docs = actions.get('docs.search') !== undefined

	/** Opens it, on an action's page if `page` names one. */
	export function show(page?: string) {
		if (page) at = page
		open = true
	}
	export function toggle() {
		if (open) open = false
		else show()
	}

	$effect(() => {
		if (open) return void tick().then(() => (root = document.querySelector<HTMLElement>('.parasol-palette:not([data-contained])')))
		root = null
	})
</script>

<CommandPalette bind:open bind:at {actions} searchIn={docs ? 'docs.search' : undefined} label="Command bar" placeholder={docs ? 'Search commands and docs' : 'Search commands'} remember="parasolui-site:command-bar" />
<ShellTooltipHost {root} />

<style>
	/* The site's bar (the only palette not held inside a demo): roomier rows in a larger type, on
	   frosted glass over the page. On a phone it is the kit's own search screen. The palette measures its rows, so the taller row needs no number here. */
	:global(.parasol-palette:not([data-contained], [data-screen])) {
		background: color-mix(in srgb, var(--popover) 72%, transparent);
		backdrop-filter: blur(var(--parasol-space-6)) saturate(1.6);
		/* It appears the moment it's asked for, as Spotlight and Raycast do: no fade in. */
		animation: none;
	}
	:global(.parasol-palette-scrim:not([data-contained], [data-screen])) {
		animation: none;
	}
	:global(.parasol-palette:not([data-contained], [data-screen]) :is(.parasol-palette-row, .parasol-palette-label)) {
		font-size: var(--parasol-font-size-14, 0.875rem);
	}
	/* The search field reads larger than the rows, as Spotlight's and Raycast's do. */
	:global(.parasol-palette:not([data-contained], [data-screen]) .parasol-palette-field) {
		height: calc(var(--parasol-space-7) * 2);
		/* The rows' own inset, so the magnifier stands on their icons' edge. */
		padding-inline: 1.125rem;
	}
	:global(.parasol-palette.parasol-palette:not([data-contained], [data-screen]) .parasol-palette-field :is(input, .parasol-palette-placeholder)) {
		font-size: var(--parasol-font-size-18, 1.125rem);
	}
	:global(.parasol-palette:not([data-contained], [data-screen]) .parasol-palette-field .parasol-palette-glass) {
		width: 1.25rem;
		height: 1.25rem;
	}
	:global(.parasol-palette:not([data-contained], [data-screen]) .parasol-palette-group) {
		font-size: var(--parasol-type-label);
	}
	/* Each command's icon on a tile of its own hue, as Raycast's app icons sit. */
	:global(.parasol-palette:not([data-contained], [data-screen]) .parasol-palette-row .parasol-palette-hue) {
		width: 1.625rem;
		height: 1.625rem;
		border-radius: var(--parasol-radius-6);
	}
</style>
