<!--
  The header's Theme button once the kit is here: the same button as index.html's (main.ts swaps it
  in, so nothing moves), with the kit's tooltip. Its first click loads the kit's ThemeMenu, which
  takes over the button and opens the kit's theme picker in a popover; a pick switches the page and
  every demo through the site's one theme state, as the Themes section's swatches do.
-->
<script lang="ts">
	import { tick, type Component } from 'svelte'
	import { shellTooltip, ShellTooltipHost } from '@parasolui/ui/desktop'
	import { theme } from '../demos/notes/theme.svelte'

	let { open: openFirst = false }: { open?: boolean } = $props()

	let root = $state<HTMLElement | null>(null)
	let Menu = $state.raw<Component<{ theme: typeof theme; open?: boolean; trigger?: unknown }> | null>(null)
	let open = $state(false)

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

<!-- display: contents: the button stays a flex item of the header, as the static one is. -->
<span class="contents" bind:this={root}>
	{#snippet face()}
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
			><path d="M12 22a1 1 0 0 1 0-20a10 9 0 0 1 10 9a5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" /><circle cx="13.5" cy="6.5" r=".5" fill="currentColor" /><circle
				cx="17.5"
				cy="10.5"
				r=".5"
				fill="currentColor" /><circle cx="6.5" cy="12.5" r=".5" fill="currentColor" /><circle cx="8.5" cy="7.5" r=".5" fill="currentColor" /></svg>
	{/snippet}
	{#if Menu}
		<Menu {theme} bind:open>
			{#snippet trigger(props: Record<string, unknown>)}
				<!-- button-ok: the copy of index.html's static header button, drawn by the page's CSS before the kit loads, so the swap moves nothing -->
				<button {...props} type="button" class="lp-icon lp-theme-btn" id="theme-btn" aria-label="Theme" {@attach shellTooltip('Theme')}>{@render face()}</button>
			{/snippet}
		</Menu>
	{:else}
		<!-- button-ok: the copy of index.html's static header button, drawn by the page's CSS before the kit loads, so the swap moves nothing -->
		<button type="button" class="lp-icon lp-theme-btn" id="theme-btn" aria-label="Theme" aria-haspopup="dialog" aria-expanded="false" onclick={load} {@attach shellTooltip('Theme')}
			>{@render face()}</button>
	{/if}
	<ShellTooltipHost {root} />
</span>
