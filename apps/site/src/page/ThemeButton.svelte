<!--
  The header's Theme button once the kit is here: the same SiteHeaderButton as the plain one
  SiteTop.svelte draws first (main.ts swaps it in, so nothing moves). Its first click loads the
  kit's ThemeMenu, which takes over the button and opens the kit's theme picker in a popover; a
  pick switches the page and every demo through the site's one theme state, as the Themes
  section's swatches do. It also draws the header's kit tooltips (Theme, GitHub, Menu, Close).
-->
<script lang="ts">
	import { tick, type Component } from 'svelte'
	import { ShellTooltipHost } from '@parasolui/ui/desktop'
	import { SiteHeaderButton } from '@parasolui/site'
	import { theme } from '../demos/notes/theme.svelte'

	let { open: openFirst = false }: { open?: boolean } = $props()

	let root = $state<HTMLElement | null>(null)
	let Menu = $state.raw<Component<{ theme: typeof theme; open?: boolean; trigger?: unknown }> | null>(null)
	let open = $state(false)
	/** The header and its phone menu, where the tooltips are. */
	const header = $derived(root?.closest<HTMLElement>('.lp-top') ?? root)

	async function load() {
		const { ThemeMenu } = await import('@parasolui/ui/theme-picker')
		Menu = ThemeMenu as unknown as typeof Menu
		// Focused and opened through its new trigger (the first button is gone), so Escape and a pick return focus to it.
		await tick()
		const trigger = root?.querySelector<HTMLElement>('#theme-btn')
		trigger?.focus({ preventScroll: true })
		trigger?.click()
	}
	$effect(() => {
		if (openFirst) void load()
	})
</script>

<!-- display: contents: the button stays a flex item of the header, as the plain one is. -->
<span class="contents" bind:this={root}>
	{#if Menu}
		<Menu {theme} bind:open>
			{#snippet trigger(props: Record<string, unknown>)}
				<SiteHeaderButton {...props} icon="theme" label="Theme" id="theme-btn" class="lp-theme-btn" />
			{/snippet}
		</Menu>
	{:else}
		<SiteHeaderButton icon="theme" label="Theme" id="theme-btn" class="lp-theme-btn" aria-haspopup="dialog" aria-expanded="false" onclick={load} />
	{/if}
	<ShellTooltipHost root={header} />
</span>
