<!--
  The site's command bar: the kit's CommandPalette as an ordinary modal dialog over the whole
  window, on the site's actions (site-actions.ts). command-bar.ts mounts it once, the first time it
  is asked for (⌘K or Ctrl+K anywhere on the page, or the Command bar section's button), and opens
  and closes it through `show` and `toggle`. Closing returns focus to what had it.

  Set theme… is a gallery of the kit's theme cards, wider than the bar's default and up to four
  across, on the site's one theme state, so a pick restyles the page and every demo on it.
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

	/** What had focus before it opened, which gets it back when it closes. */
	let opener: HTMLElement | null = null

	/** Opens it, on an action's page if `page` names one. */
	export function show(page?: string) {
		if (page) at = page
		if (!open) opener = document.activeElement as HTMLElement | null
		open = true
	}
	export function toggle() {
		if (open) open = false
		else show()
	}

	$effect(() => {
		if (open) return void tick().then(() => (root = document.querySelector<HTMLElement>('.parasol-palette:not([data-contained])')))
		root = null
		// workaround: the kit's palette has no trigger to hand focus back to, so it lands on the page.
		// Back to what had it, unless a command put it somewhere (an example's Back button).
		const to = opener
		if (!to) return
		let frames = 0
		const settle = (): void => {
			// The palette leaves a frame or two after it closes; wait for it, at most a few frames.
			if (document.querySelector('.parasol-palette:not([data-contained])') && ++frames < 10) return void requestAnimationFrame(settle)
			const now = document.activeElement
			if (to.isConnected && (!now || now === document.body || now === document.documentElement)) to.focus({ preventScroll: true })
		}
		requestAnimationFrame(settle)
	})
</script>

<CommandPalette bind:open bind:at {actions} label="Command bar" placeholder="Search commands" remember="parasolui-site:command-bar" />
<ShellTooltipHost {root} />

<style>
	/* The site's bar is the page's one palette not drawn inside a demo (theirs are `container`ed). Its
	   theme gallery is wider than a list of commands, so four cards fit across. */
	:global(.parasol-palette:not([data-contained]):has(.parasol-palette-list[data-view='gallery'])) {
		width: min(60rem, calc(100vw - 2rem));
		max-height: min(80vh, 46rem);
	}
	:global(.parasol-palette:not([data-contained]) .parasol-palette-list[data-view='gallery']) {
		grid-template-columns: repeat(4, minmax(0, 1fr));
	}
	@media (max-width: 760px) {
		:global(.parasol-palette:not([data-contained]) .parasol-palette-list[data-view='gallery']) {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (max-width: 560px) {
		:global(.parasol-palette:not([data-contained]) .parasol-palette-list[data-view='gallery']) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
